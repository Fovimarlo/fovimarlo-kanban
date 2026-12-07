import { t } from "@lingui/core/macro";
import { useRef, useState } from "react";
import {
  HiOutlineDocument,
  HiOutlinePaperClip,
  HiOutlinePhoto,
  HiXMark,
} from "react-icons/hi2";

import type { RouterOutputs } from "~/utils/api";
import Button from "~/components/Button";
import { usePopup } from "~/providers/popup";
import { api } from "~/utils/api";
import { useCustomerAttachmentUpload } from "../useCustomerAttachmentUpload";

type Attachment = RouterOutputs["customer"]["byId"]["attachments"][number];

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** File list of a customer or one of its sections, with upload and delete. */
export function CustomerAttachments({
  customerPublicId,
  sectionPublicId,
  attachments,
  showUploadButton = true,
}: {
  customerPublicId: string;
  sectionPublicId?: string;
  attachments: Attachment[];
  showUploadButton?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const utils = api.useUtils();
  const { showPopup } = usePopup();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const { uploadFiles, uploading } = useCustomerAttachmentUpload(
    customerPublicId,
    sectionPublicId,
  );

  const deleteAttachment = api.customer.deleteAttachment.useMutation({
    onSuccess: async () => {
      setConfirmDeleteId(null);
      await Promise.all([
        utils.customer.byId.invalidate({ customerPublicId }),
        utils.customer.list.invalidate(),
      ]);
    },
    onError: () =>
      showPopup({
        header: t`Something went wrong`,
        message: t`Please try again later, or contact customer support.`,
        icon: "error",
      }),
  });

  if (attachments.length === 0 && !showUploadButton) return null;

  return (
    <div className="flex flex-col gap-1.5">
      {attachments.length > 0 && (
        <ul className="flex flex-col gap-1">
          {attachments.map((attachment) => {
            const Icon = attachment.contentType.startsWith("image/")
              ? HiOutlinePhoto
              : HiOutlineDocument;
            return (
              <li
                key={attachment.publicId}
                className="group/file flex items-center gap-2 rounded-md bg-light-100 px-2 py-1.5 text-xs dark:bg-dark-100"
              >
                <Icon className="h-4 w-4 flex-shrink-0 text-light-900 dark:text-dark-900" />
                {attachment.url ? (
                  <a
                    href={attachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 truncate font-medium text-light-1000 hover:underline dark:text-dark-1000"
                    title={attachment.originalFilename}
                  >
                    {attachment.originalFilename}
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-light-1000 dark:text-dark-1000">
                    {attachment.originalFilename}
                  </span>
                )}
                <span className="flex-shrink-0 tabular-nums text-light-900 dark:text-dark-900">
                  {formatSize(attachment.size)}
                </span>
                {confirmDeleteId === attachment.publicId ? (
                  <span className="flex flex-shrink-0 items-center gap-1">
                    <Button
                      size="xs"
                      variant="danger"
                      isLoading={deleteAttachment.isPending}
                      onClick={() =>
                        deleteAttachment.mutate({
                          attachmentPublicId: attachment.publicId,
                        })
                      }
                    >
                      {t`Delete`}
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      {t`Cancel`}
                    </Button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(attachment.publicId)}
                    className="flex-shrink-0 rounded p-0.5 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200 md:opacity-0 md:group-focus-within/file:opacity-100 md:group-hover/file:opacity-100"
                    aria-label={t`Delete ${attachment.originalFilename}`}
                  >
                    <HiXMark className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {showUploadButton && (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void uploadFiles(files);
            }}
          />
          <div className="self-start">
            <Button
              size="xs"
              variant="ghost"
              iconLeft={<HiOutlinePaperClip />}
              isLoading={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {t`Attach file`}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
