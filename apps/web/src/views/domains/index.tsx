import { plural, t } from "@lingui/core/macro";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import {
  HiChevronDown,
  HiChevronUp,
  HiOutlineArrowDownTray,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
} from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import type { DomainAccountValues, DomainPaymentStatus } from "./utils";
import type { RouterOutputs } from "~/utils/api";
import Button from "~/components/Button";
import { PageHead } from "~/components/PageHead";
import { useLocalisation } from "~/hooks/useLocalisation";
import { usePopup } from "~/providers/popup";
import { useWorkspace } from "~/providers/workspace";
import { api } from "~/utils/api";
import {
  DomainAccountForm,
  fieldClassName,
} from "./components/DomainAccountForm";
import { DomainImportForm } from "./components/DomainImportForm";
import {
  PAYMENT_STATUSES,
  PaymentStatusBadge,
  paymentStatusLabel,
} from "./components/PaymentStatusBadge";
import { daysUntil } from "./utils";

type DomainAccount = RouterOutputs["domainAccount"]["list"][number];
type SortKey =
  | "name"
  | "domainExpiresAt"
  | "renewalDate"
  | "price"
  | "paymentStatus";
type Panel = { type: "create" } | { type: "import" } | null;

const UPCOMING_DAYS = 30;

const liraFormatter = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  maximumFractionDigits: 0,
});

const compareNullable = <T,>(
  a: T | null,
  b: T | null,
  compare: (x: T, y: T) => number,
) => {
  // Empty values always go last, regardless of sort direction
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return compare(a, b);
};

const toValues = (account: DomainAccount): DomainAccountValues => ({
  name: account.name,
  url: account.url,
  domainExpiresAt: account.domainExpiresAt,
  domainProvider: account.domainProvider,
  hostingProvider: account.hostingProvider,
  mailProvider: account.mailProvider,
  renewalDate: account.renewalDate,
  price: account.price,
  cost: account.cost,
  paymentStatus: account.paymentStatus,
  notes: account.notes,
});

const displayHost = (url: string) =>
  url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");

const safeHref = (url: string) =>
  /^https?:\/\//i.test(url) ? url : `https://${url}`;

export default function DomainsView() {
  const { workspace } = useWorkspace();
  const isAdmin = workspace.role === "admin";
  const { dateLocale } = useLocalisation();
  const { showPopup } = usePopup();
  const utils = api.useUtils();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<DomainPaymentStatus | "">(
    "",
  );
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: "renewalDate",
    desc: false,
  });
  const [panel, setPanel] = useState<Panel>(null);
  const [editingPublicId, setEditingPublicId] = useState<string | null>(null);
  const [confirmDeletePublicId, setConfirmDeletePublicId] = useState<
    string | null
  >(null);

  const enabled =
    isAdmin && !!workspace.publicId && workspace.publicId.length >= 12;

  const { data: accounts, isLoading } = api.domainAccount.list.useQuery(
    { workspacePublicId: workspace.publicId },
    { enabled },
  );

  const onError = () =>
    showPopup({
      header: t`Something went wrong`,
      message: t`Please try again later, or contact customer support.`,
      icon: "error",
    });
  const refresh = () => utils.domainAccount.list.invalidate();

  const createAccount = api.domainAccount.create.useMutation({
    onSuccess: async () => {
      setPanel(null);
      await refresh();
    },
    onError,
  });
  const importAccounts = api.domainAccount.import.useMutation({
    onSuccess: async ({ created, skipped }) => {
      setPanel(null);
      showPopup({
        header: t`Import complete`,
        message: t`${created} added, ${skipped} skipped as duplicates.`,
        icon: "success",
      });
      await refresh();
    },
    onError,
  });
  const updateAccount = api.domainAccount.update.useMutation({
    onSuccess: async () => {
      setEditingPublicId(null);
      await refresh();
    },
    onError,
  });
  const deleteAccount = api.domainAccount.delete.useMutation({
    onSuccess: async () => {
      setConfirmDeletePublicId(null);
      await refresh();
    },
    onError,
  });

  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr");
    const filtered = (accounts ?? []).filter((account) => {
      if (statusFilter && account.paymentStatus !== statusFilter) return false;
      if (!query) return true;
      return [
        account.name,
        account.url,
        account.domainProvider,
        account.hostingProvider,
        account.mailProvider,
        account.notes,
      ].some((value) => value?.toLocaleLowerCase("tr").includes(query));
    });

    const direction = sort.desc ? -1 : 1;
    return [...filtered].sort((a, b) => {
      switch (sort.key) {
        case "price":
          return compareNullable(
            a.price,
            b.price,
            (x, y) => (x - y) * direction,
          );
        case "name":
          return a.name.localeCompare(b.name, "tr") * direction;
        default:
          return compareNullable(
            a[sort.key],
            b[sort.key],
            (x, y) => x.localeCompare(y) * direction,
          );
      }
    });
  }, [accounts, search, statusFilter, sort]);

  const upcomingCount = useMemo(
    () =>
      (accounts ?? []).filter((account) => {
        if (!account.renewalDate || account.paymentStatus === "cancelling")
          return false;
        const days = daysUntil(account.renewalDate);
        return days >= 0 && days <= UPCOMING_DAYS;
      }).length,
    [accounts],
  );

  const formatDate = (dateKey: string | null) =>
    dateKey
      ? format(new Date(`${dateKey}T00:00:00`), "d MMM yyyy", {
          locale: dateLocale,
        })
      : null;

  const renderDate = (dateKey: string | null, highlight: boolean) => {
    if (!dateKey)
      return <span className="text-light-800 dark:text-dark-800">—</span>;
    const days = daysUntil(dateKey);
    return (
      <span
        className={twMerge(
          "whitespace-nowrap",
          highlight &&
            days < 0 &&
            "text-light-800 line-through decoration-light-600 dark:text-dark-800",
          highlight &&
            days >= 0 &&
            days <= UPCOMING_DAYS &&
            "font-semibold text-amber-600 dark:text-amber-400",
        )}
        title={
          days >= 0
            ? plural(days, { one: "in # day", other: "in # days" })
            : plural(-days, { one: "# day ago", other: "# days ago" })
        }
      >
        {formatDate(dateKey)}
      </span>
    );
  };

  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev.key === key ? { key, desc: !prev.desc } : { key, desc: false },
    );

  const sortableHeader = (key: SortKey, label: string) => (
    <th scope="col" className="px-3 py-2 text-left font-semibold">
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className="flex items-center gap-1 hover:text-light-1000 dark:hover:text-dark-1000"
      >
        {label}
        {sort.key === key &&
          (sort.desc ? (
            <HiChevronDown className="h-3.5 w-3.5" />
          ) : (
            <HiChevronUp className="h-3.5 w-3.5" />
          ))}
      </button>
    </th>
  );

  const plainHeader = (label: string) => (
    <th scope="col" className="px-3 py-2 text-left font-semibold">
      {label}
    </th>
  );

  const emptyCell = (
    <span className="text-light-800 dark:text-dark-800">—</span>
  );

  if (!isAdmin) {
    return (
      <>
        <PageHead title={t`Domains | ${workspace.name}`} />
        <div className="m-auto max-w-[1100px] p-8 px-5 md:px-28 md:py-12">
          <h1 className="mb-2 font-bold tracking-tight text-neutral-900 dark:text-dark-1000 sm:text-[1.2rem]">
            {t`Domains`}
          </h1>
          <p className="text-sm text-light-900 dark:text-dark-900">
            {t`Only workspace admins can view this page.`}
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead title={t`Domains | ${workspace.name}`} />
      <div className="m-auto h-full max-w-[1600px] p-8 px-5 md:px-10 md:py-12">
        <div className="mb-6 flex w-full flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-bold tracking-tight text-neutral-900 dark:text-dark-1000 sm:text-[1.2rem]">
              {t`Domains`}
            </h1>
            {accounts && (
              <p className="text-xs text-light-900 dark:text-dark-900">
                {plural(accounts.length, {
                  one: "# account",
                  other: "# accounts",
                })}
                {upcomingCount > 0 &&
                  ` · ${plural(upcomingCount, {
                    one: "# renewal in the next 30 days",
                    other: "# renewals in the next 30 days",
                  })}`}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<HiOutlineArrowDownTray />}
              onClick={() =>
                setPanel(panel?.type === "import" ? null : { type: "import" })
              }
            >
              {t`Import from ClickUp`}
            </Button>
            <Button
              size="sm"
              iconLeft={<HiOutlinePlus />}
              onClick={() =>
                setPanel(panel?.type === "create" ? null : { type: "create" })
              }
            >
              {t`Add domain`}
            </Button>
          </div>
        </div>

        {panel && (
          <section className="mb-6 rounded-lg border border-light-300 bg-light-50 p-4 dark:border-dark-300 dark:bg-dark-50">
            <h2 className="mb-3 text-sm font-semibold text-light-1000 dark:text-dark-1000">
              {panel.type === "create" ? t`New domain` : t`Import from ClickUp`}
            </h2>
            {panel.type === "create" ? (
              <DomainAccountForm
                isSubmitting={createAccount.isPending}
                submitLabel={t`Add domain`}
                onCancel={() => setPanel(null)}
                onSubmit={(values) =>
                  createAccount.mutateAsync({
                    workspacePublicId: workspace.publicId,
                    ...values,
                  })
                }
              />
            ) : (
              <DomainImportForm
                isSubmitting={importAccounts.isPending}
                onCancel={() => setPanel(null)}
                onSubmit={(items) =>
                  importAccounts.mutateAsync({
                    workspacePublicId: workspace.publicId,
                    items,
                  })
                }
              />
            )}
          </section>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t`Search domains, providers, notes…`}
            aria-label={t`Search`}
            className={`${fieldClassName} max-w-xs`}
          />
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as DomainPaymentStatus | "")
            }
            aria-label={t`Filter by payment status`}
            className={`${fieldClassName} w-auto pr-8`}
          >
            <option value="">{t`All statuses`}</option>
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {paymentStatusLabel(status)}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-lg bg-light-200 dark:bg-dark-200"
              />
            ))}
          </div>
        ) : !accounts?.length ? (
          <p className="text-sm text-light-900 dark:text-dark-900">
            {t`No domains yet. Add one, or import your list from ClickUp.`}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-light-300 dark:border-dark-300">
            <table className="min-w-full divide-y divide-light-300 text-sm dark:divide-dark-300">
              <thead className="bg-light-100 text-xs text-light-900 dark:bg-dark-100 dark:text-dark-900">
                <tr>
                  {sortableHeader("name", t`Name`)}
                  {sortableHeader("domainExpiresAt", t`Domain expiry`)}
                  {plainHeader(t`Domain`)}
                  {plainHeader(t`Hosting`)}
                  {plainHeader(t`Mail`)}
                  {sortableHeader("renewalDate", t`Renewal date`)}
                  {sortableHeader("price", t`Price`)}
                  {sortableHeader("paymentStatus", t`Status`)}
                  {plainHeader(t`Notes`)}
                  <th scope="col" className="w-px px-3 py-2">
                    <span className="sr-only">{t`Actions`}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-300 bg-light-50 dark:divide-dark-300 dark:bg-dark-50">
                {rows.map((account) =>
                  editingPublicId === account.publicId ? (
                    <tr key={account.publicId}>
                      <td colSpan={10} className="p-4">
                        <DomainAccountForm
                          initialValues={toValues(account)}
                          isSubmitting={updateAccount.isPending}
                          submitLabel={t`Save`}
                          onCancel={() => setEditingPublicId(null)}
                          onSubmit={(values) =>
                            updateAccount.mutateAsync({
                              domainAccountPublicId: account.publicId,
                              ...values,
                            })
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    <tr
                      key={account.publicId}
                      className="group align-top text-light-1000 dark:text-dark-1000"
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium">{account.name}</div>
                        {account.url && (
                          <a
                            href={safeHref(account.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-light-900 hover:underline dark:text-dark-900"
                          >
                            {displayHost(account.url)}
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {renderDate(account.domainExpiresAt, true)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {account.domainProvider ?? emptyCell}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {account.hostingProvider ?? emptyCell}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {account.mailProvider ?? emptyCell}
                      </td>
                      <td className="px-3 py-2">
                        {renderDate(
                          account.renewalDate,
                          account.paymentStatus !== "cancelling",
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                        {account.price != null
                          ? liraFormatter.format(account.price)
                          : emptyCell}
                      </td>
                      <td className="px-3 py-2">
                        <PaymentStatusBadge status={account.paymentStatus} />
                      </td>
                      <td className="max-w-xs px-3 py-2">
                        {account.notes ? (
                          <p
                            className="line-clamp-2 whitespace-pre-wrap text-xs text-light-900 dark:text-dark-900"
                            title={account.notes}
                          >
                            {account.notes}
                          </p>
                        ) : (
                          emptyCell
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {confirmDeletePublicId === account.publicId ? (
                          <div className="flex items-center gap-1">
                            <Button
                              size="xs"
                              variant="danger"
                              isLoading={deleteAccount.isPending}
                              onClick={() =>
                                deleteAccount.mutate({
                                  domainAccountPublicId: account.publicId,
                                })
                              }
                            >
                              {t`Delete`}
                            </Button>
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => setConfirmDeletePublicId(null)}
                            >
                              {t`Cancel`}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingPublicId(account.publicId)
                              }
                              className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200"
                              aria-label={t`Edit ${account.name}`}
                            >
                              <HiOutlinePencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeletePublicId(account.publicId)
                              }
                              className="rounded p-1 text-light-900 hover:bg-light-200 dark:text-dark-900 dark:hover:bg-dark-200"
                              aria-label={t`Delete ${account.name}`}
                            >
                              <HiOutlineTrash className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ),
                )}
                {rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-3 py-6 text-center text-sm text-light-900 dark:text-dark-900"
                    >
                      {t`No domains match your filters.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
