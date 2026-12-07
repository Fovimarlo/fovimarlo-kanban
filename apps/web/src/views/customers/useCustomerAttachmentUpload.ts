import { t } from "@lingui/core/macro";
import { env } from "next-runtime-env";
import { useCallback, useState } from "react";

import { usePopup } from "~/providers/popup";
import { api } from "~/utils/api";

const MAX_SIZE_BYTES = 50 * 1024 * 1024; // keep in sync with /api/upload/customer-attachment

/**
 * Uploads files to a customer, optionally into one of its sections, then
 * refreshes the customer.
 */
export function useCustomerAttachmentUpload(
  customerPublicId: string,
  sectionPublicId?: string,
) {
  const { showPopup } = usePopup();
  const utils = api.useUtils();
  const [uploading, setUploading] = useState(false);

  const uploadFiles = useCallback(
    async (files: File[]) => {
      const valid = files.filter((file) => file.size > 0);
      const tooLarge = valid.filter((file) => file.size > MAX_SIZE_BYTES);
      const toUpload = valid.filter((file) => file.size <= MAX_SIZE_BYTES);

      if (tooLarge.length > 0) {
        showPopup({
          header: t`File too large`,
          message: t`Files must be smaller than 50MB: ${tooLarge
            .map((file) => file.name)
            .join(", ")}`,
          icon: "error",
        });
      }
      if (toUpload.length === 0) return;

      setUploading(true);
      const baseUrl = env("NEXT_PUBLIC_BASE_URL") ?? "";
      const query = new URLSearchParams({ customerPublicId });
      if (sectionPublicId) query.set("sectionPublicId", sectionPublicId);
      let failed = 0;

      for (const file of toUpload) {
        try {
          const response = await fetch(
            `${baseUrl}/api/upload/customer-attachment?${query.toString()}`,
            {
              method: "POST",
              headers: {
                "Content-Type": file.type || "application/octet-stream",
                "x-original-filename": encodeURIComponent(file.name || "file"),
              },
              body: file,
            },
          );
          if (!response.ok) failed++;
        } catch {
          failed++;
        }
      }

      try {
        await Promise.all([
          utils.customer.byId.invalidate({ customerPublicId }),
          utils.customer.list.invalidate(),
        ]);
      } finally {
        setUploading(false);
      }

      if (failed > 0)
        showPopup({
          header: t`Upload failed`,
          message: t`Failed to upload attachment. Please try again.`,
          icon: "error",
        });
    },
    [customerPublicId, sectionPublicId, showPopup, utils],
  );

  return { uploadFiles, uploading };
}
