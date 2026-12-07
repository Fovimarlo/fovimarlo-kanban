import type { NextApiRequest, NextApiResponse } from "next";
import { Upload } from "@aws-sdk/lib-storage";

import { createNextApiContext } from "@kan/api/trpc-context";
import { withApiLogging } from "@kan/api/utils/apiLogging";
import { withRateLimit } from "@kan/api/utils/rateLimit";
import * as customerRepo from "@kan/db/repository/customer.repo";
import * as permissionRepo from "@kan/db/repository/permission.repo";
import * as workspaceRepo from "@kan/db/repository/workspace.repo";
import { createLogger } from "@kan/logger";
import { createS3Client, generateUID } from "@kan/shared/utils";

import { env } from "~/env";

const log = createLogger("api");

// Keep in sync with useCustomerAttachmentUpload
const MAX_SIZE_BYTES = 50 * 1024 * 1024; // 50MB

export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Streams a file to the attachments bucket and stores it as a file of a
 * customer (admins only). `sectionPublicId` optionally ties it to a section.
 */
export default withRateLimit(
  { points: 100, duration: 60 },
  withApiLogging(async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    try {
      const { user, db } = await createNextApiContext(req);

      if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const bucket = env.NEXT_PUBLIC_ATTACHMENTS_BUCKET_NAME;
      if (!bucket) {
        return res
          .status(500)
          .json({ error: "Attachments bucket not configured" });
      }

      const { customerPublicId, sectionPublicId } = req.query;
      if (
        typeof customerPublicId !== "string" ||
        customerPublicId.length < 12
      ) {
        return res.status(400).json({ error: "Invalid customerPublicId" });
      }
      if (
        sectionPublicId !== undefined &&
        (typeof sectionPublicId !== "string" || sectionPublicId.length < 12)
      ) {
        return res.status(400).json({ error: "Invalid sectionPublicId" });
      }

      const contentType = req.headers["content-type"];
      const contentLengthHeader = req.headers["content-length"];
      const contentLength = contentLengthHeader
        ? Number.parseInt(contentLengthHeader, 10)
        : NaN;

      if (typeof contentType !== "string") {
        return res.status(400).json({ error: "Missing content type" });
      }

      if (!Number.isFinite(contentLength) || contentLength <= 0) {
        return res
          .status(400)
          .json({ error: "Missing or invalid content length" });
      }

      if (contentLength > MAX_SIZE_BYTES) {
        return res.status(400).json({ error: "File too large" });
      }

      const rawFilenameHeader =
        (req.headers["x-original-filename"] as string | undefined) ?? "file";
      const originalFilename = (() => {
        try {
          return decodeURIComponent(rawFilenameHeader);
        } catch {
          return rawFilenameHeader;
        }
      })().substring(0, 255);

      const sanitizedFilename = originalFilename
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .substring(0, 200);

      const customer = await customerRepo.getByPublicId(db, customerPublicId);
      if (!customer) {
        return res.status(404).json({ error: "Customer not found" });
      }

      const member = await permissionRepo.getMemberWithRole(
        db,
        user.id,
        customer.workspaceId,
      );
      if (member?.role !== "admin") {
        return res.status(403).json({ error: "Permission denied" });
      }

      let sectionId: number | null = null;
      if (sectionPublicId) {
        const section = await customerRepo.getSectionByPublicId(
          db,
          sectionPublicId,
        );
        if (!section || section.customer.id !== customer.id) {
          return res.status(404).json({ error: "Section not found" });
        }
        sectionId = section.id;
      }

      const workspace = await workspaceRepo.getById(db, customer.workspaceId);
      if (!workspace) {
        return res.status(404).json({ error: "Workspace not found" });
      }

      const s3Key = `${workspace.publicId}/customers/${customerPublicId}/${generateUID()}-${sanitizedFilename}`;

      const upload = new Upload({
        client: createS3Client(),
        params: {
          Bucket: bucket,
          Key: s3Key,
          Body: req,
          ContentType: contentType,
          ContentLength: contentLength,
        },
        leavePartsOnError: false,
      });

      await upload.done();

      const attachment = await customerRepo.createAttachment(db, {
        customerId: customer.id,
        sectionId,
        filename: sanitizedFilename,
        originalFilename,
        contentType,
        size: contentLength,
        s3Key,
        createdBy: user.id,
      });

      if (!attachment) {
        return res.status(500).json({ error: "Failed to create attachment" });
      }

      return res.status(200).json({ attachment });
    } catch (error) {
      log.error({ err: error }, "Customer attachment upload failed");
      return res.status(500).json({ error: "Internal server error" });
    }
  }),
);
