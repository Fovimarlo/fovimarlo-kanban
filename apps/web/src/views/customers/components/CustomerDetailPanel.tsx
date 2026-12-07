import { Dialog, Transition } from "@headlessui/react";
import { t } from "@lingui/core/macro";
import { format } from "date-fns";
import { Fragment, useState } from "react";
import {
  HiOutlineClipboard,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
  HiXMark,
} from "react-icons/hi2";

import type { CustomerStatus } from "@kan/shared/constants";

import type { RouterOutputs } from "~/utils/api";
import Button from "~/components/Button";
import PriorityBadge from "~/components/PriorityBadge";
import { useLocalisation } from "~/hooks/useLocalisation";
import { usePopup } from "~/providers/popup";
import { api } from "~/utils/api";
import { fieldClassName } from "~/views/domains/components/DomainAccountForm";
import {
  CUSTOMER_STATUS_COLOURS,
  CUSTOMER_STATUSES,
  customerStatusLabel,
} from "../statuses";
import { CustomerAttachments } from "./CustomerAttachments";
import { CustomerForm } from "./CustomerForm";

type CustomerDetail = RouterOutputs["customer"]["byId"];
type Section = CustomerDetail["sections"][number];

const useCustomerMutations = (customerPublicId: string) => {
  const utils = api.useUtils();
  const { showPopup } = usePopup();

  const onError = () =>
    showPopup({
      header: t`Something went wrong`,
      message: t`Please try again later, or contact customer support.`,
      icon: "error",
    });

  const refresh = async () => {
    await Promise.all([
      utils.customer.byId.invalidate({ customerPublicId }),
      utils.customer.list.invalidate(),
    ]);
  };

  return { onError, refresh };
};

function SectionBlock({
  section,
  customerPublicId,
}: {
  section: Section;
  customerPublicId: string;
}) {
  const { onError, refresh } = useCustomerMutations(customerPublicId);
  const { showPopup } = usePopup();
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState(section.title);
  const [content, setContent] = useState(section.content ?? "");

  const updateSection = api.customer.updateSection.useMutation({
    onSuccess: async () => {
      setIsEditing(false);
      await refresh();
    },
    onError,
  });
  const deleteSection = api.customer.deleteSection.useMutation({
    onSuccess: refresh,
    onError,
  });

  const copy = async () => {
    if (!section.content) return;
    try {
      await navigator.clipboard.writeText(section.content);
      showPopup({
        header: t`Copied`,
        message: t`${section.title} copied to the clipboard.`,
        icon: "success",
      });
    } catch {
      onError();
    }
  };

  if (isEditing) {
    return (
      <form
        className="flex flex-col gap-2 rounded-lg border border-light-300 p-3 dark:border-dark-300"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          updateSection.mutate({
            sectionPublicId: section.publicId,
            title,
            content,
          });
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setIsEditing(false);
          }
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={255}
          required
          aria-label={t`Section title`}
          className={fieldClassName}
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={Math.min(16, Math.max(4, content.split("\n").length + 1))}
          maxLength={50000}
          autoFocus
          aria-label={t`Section content`}
          className={`${fieldClassName} resize-y font-mono text-xs`}
        />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              setTitle(section.title);
              setContent(section.content ?? "");
              setIsEditing(false);
            }}
          >
            {t`Cancel`}
          </Button>
          <Button type="submit" size="xs" isLoading={updateSection.isPending}>
            {t`Save`}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="group rounded-lg border border-light-300 p-3 dark:border-dark-300">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-light-1000 dark:text-dark-1000">
          {section.title}
        </h4>
        {confirmDelete ? (
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant="danger"
              isLoading={deleteSection.isPending}
              onClick={() =>
                deleteSection.mutate({ sectionPublicId: section.publicId })
              }
            >
              {t`Delete`}
            </Button>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => setConfirmDelete(false)}
            >
              {t`Cancel`}
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
            {section.content && (
              <button
                type="button"
                onClick={() => void copy()}
                className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200"
                aria-label={t`Copy ${section.title}`}
              >
                <HiOutlineClipboard className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200"
              aria-label={t`Edit ${section.title}`}
            >
              <HiOutlinePencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200"
              aria-label={t`Delete ${section.title}`}
            >
              <HiOutlineTrash className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      {section.content ? (
        <p className="whitespace-pre-wrap break-words text-sm text-light-900 dark:text-dark-900">
          {section.content}
        </p>
      ) : (
        section.attachments.length === 0 && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="text-sm italic text-light-800 hover:underline dark:text-dark-800"
          >
            {t`Empty – click to add`}
          </button>
        )
      )}
      <div className="mt-2">
        <CustomerAttachments
          customerPublicId={customerPublicId}
          sectionPublicId={section.publicId}
          attachments={section.attachments}
        />
      </div>
    </div>
  );
}

function NewSectionForm({
  customerPublicId,
  onDone,
}: {
  customerPublicId: string;
  onDone: () => void;
}) {
  const { onError, refresh } = useCustomerMutations(customerPublicId);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const createSection = api.customer.createSection.useMutation({
    onSuccess: async () => {
      onDone();
      await refresh();
    },
    onError,
  });

  return (
    <form
      className="flex flex-col gap-2 rounded-lg border border-dashed border-light-600 p-3 dark:border-dark-600"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        createSection.mutate({ customerPublicId, title, content });
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onDone();
        }
      }}
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t`Title, e.g. Invoice details`}
        maxLength={255}
        required
        autoFocus
        aria-label={t`Section title`}
        className={fieldClassName}
      />
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={4}
        maxLength={50000}
        aria-label={t`Section content`}
        className={`${fieldClassName} resize-y font-mono text-xs`}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="xs" onClick={onDone}>
          {t`Cancel`}
        </Button>
        <Button
          type="submit"
          size="xs"
          isLoading={createSection.isPending}
          disabled={!title.trim()}
        >
          {t`Add section`}
        </Button>
      </div>
    </form>
  );
}

function CustomerDetailBody({
  customerPublicId,
  onClose,
}: {
  customerPublicId: string;
  onClose: () => void;
}) {
  const { dateLocale } = useLocalisation();
  const { onError, refresh } = useCustomerMutations(customerPublicId);
  const [isEditing, setIsEditing] = useState(false);
  const [isAddingSection, setIsAddingSection] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: customer, isLoading } = api.customer.byId.useQuery({
    customerPublicId,
  });

  const updateCustomer = api.customer.update.useMutation({
    onSuccess: async () => {
      setIsEditing(false);
      await refresh();
    },
    onError,
  });
  const moveCustomer = api.customer.move.useMutation({
    onSuccess: refresh,
    onError,
  });
  const deleteCustomer = api.customer.delete.useMutation({
    onSuccess: async () => {
      onClose();
      await refresh();
    },
    onError,
  });

  const formatDate = (dateKey: string | null) =>
    dateKey
      ? format(new Date(`${dateKey}T00:00:00`), "d MMM yyyy", {
          locale: dateLocale,
        })
      : null;

  if (isLoading || !customer) {
    return (
      <div className="flex flex-col gap-3 p-6">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-12 animate-pulse rounded-lg bg-light-200 dark:bg-dark-200"
          />
        ))}
      </div>
    );
  }

  const startDate = formatDate(customer.startDate);
  const endDate = formatDate(customer.endDate);

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Dialog.Title className="break-words text-lg font-bold text-light-1000 dark:text-dark-1000">
            {customer.name}
          </Dialog.Title>
          {customer.code && (
            <p className="text-xs text-light-900 dark:text-dark-900">
              {t`Code`}: {customer.code}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200"
          aria-label={t`Close`}
        >
          <HiXMark className="h-5 w-5" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: CUSTOMER_STATUS_COLOURS[customer.status] }}
        />
        <select
          value={customer.status}
          disabled={moveCustomer.isPending}
          onChange={(e) =>
            moveCustomer.mutate({
              customerPublicId,
              status: e.target.value as CustomerStatus,
              // Large index = append to the end of the target column
              index: Number.MAX_SAFE_INTEGER,
            })
          }
          aria-label={t`Status`}
          className={`${fieldClassName} w-auto pr-8`}
        >
          {CUSTOMER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {customerStatusLabel(status)}
            </option>
          ))}
        </select>
        {customer.priority && <PriorityBadge priority={customer.priority} />}
      </div>

      {isEditing ? (
        <CustomerForm
          initialValues={customer}
          showStatus={false}
          isSubmitting={updateCustomer.isPending}
          submitLabel={t`Save`}
          onCancel={() => setIsEditing(false)}
          onSubmit={({ status: _status, ...values }) =>
            updateCustomer.mutateAsync({ customerPublicId, ...values })
          }
        />
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2">
            <dt className="text-light-900 dark:text-dark-900">{t`E-mail`}</dt>
            <dd className="min-w-0 text-light-1000 dark:text-dark-1000">
              {customer.emails.length ? (
                <ul>
                  {customer.emails.map((email) => (
                    <li key={email} className="truncate">
                      <a href={`mailto:${email}`} className="hover:underline">
                        {email}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                "—"
              )}
            </dd>
            <dt className="text-light-900 dark:text-dark-900">{t`Start date`}</dt>
            <dd className="text-light-1000 dark:text-dark-1000">
              {startDate ?? "—"}
            </dd>
            <dt className="text-light-900 dark:text-dark-900">{t`End date`}</dt>
            <dd className="text-light-1000 dark:text-dark-1000">
              {endDate ?? "—"}
            </dd>
          </dl>
          {customer.notes && (
            <p className="whitespace-pre-wrap break-words rounded-lg bg-light-100 p-3 text-light-1000 dark:bg-dark-100 dark:text-dark-1000">
              {customer.notes}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="secondary"
              iconLeft={<HiOutlinePencil />}
              onClick={() => setIsEditing(true)}
            >
              {t`Edit details`}
            </Button>
            {confirmDelete ? (
              <>
                <Button
                  size="xs"
                  variant="danger"
                  isLoading={deleteCustomer.isPending}
                  onClick={() => deleteCustomer.mutate({ customerPublicId })}
                >
                  {t`Delete customer`}
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t`Cancel`}
                </Button>
              </>
            ) : (
              <Button
                size="xs"
                variant="ghost"
                iconLeft={<HiOutlineTrash />}
                onClick={() => setConfirmDelete(true)}
              >
                {t`Delete`}
              </Button>
            )}
          </div>
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-light-1000 dark:text-dark-1000">
          {t`Files`}
        </h3>
        <CustomerAttachments
          customerPublicId={customerPublicId}
          attachments={customer.attachments}
        />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-light-1000 dark:text-dark-1000">
            {t`Information`}
          </h3>
          {!isAddingSection && (
            <Button
              size="xs"
              variant="secondary"
              iconLeft={<HiOutlinePlus />}
              onClick={() => setIsAddingSection(true)}
            >
              {t`Add section`}
            </Button>
          )}
        </div>
        {isAddingSection && (
          <NewSectionForm
            customerPublicId={customerPublicId}
            onDone={() => setIsAddingSection(false)}
          />
        )}
        {customer.sections.map((section) => (
          <SectionBlock
            // Re-mount after a save so the edit form starts from fresh values
            key={`${section.publicId}:${section.title}:${section.content ?? ""}`}
            section={section}
            customerPublicId={customerPublicId}
          />
        ))}
        {customer.sections.length === 0 && !isAddingSection && (
          <p className="text-sm text-light-900 dark:text-dark-900">
            {t`No information sections yet.`}
          </p>
        )}
      </section>
    </div>
  );
}

export function CustomerDetailPanel({
  customerPublicId,
  isOpen,
  onClose,
}: {
  /** Kept while the panel slides out, so its content does not vanish early. */
  customerPublicId: string | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <Transition.Root show={isOpen && !!customerPublicId} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-light-50/40 backdrop-blur-[1px] dark:bg-dark-50/40" />
        </Transition.Child>
        <div className="fixed inset-0 overflow-hidden">
          <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
            <Transition.Child
              as={Fragment}
              enter="transform transition ease-out duration-200"
              enterFrom="translate-x-full"
              enterTo="translate-x-0"
              leave="transform transition ease-in duration-150"
              leaveFrom="translate-x-0"
              leaveTo="translate-x-full"
            >
              <Dialog.Panel className="pointer-events-auto h-full w-screen max-w-xl overflow-y-auto border-l border-light-300 bg-light-50 shadow-xl dark:border-dark-300 dark:bg-dark-50">
                {customerPublicId && (
                  <CustomerDetailBody
                    customerPublicId={customerPublicId}
                    onClose={onClose}
                  />
                )}
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
}
