import type {
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/core";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { plural, t } from "@lingui/core/macro";
import { useEffect, useMemo, useState } from "react";
import {
  HiOutlineEnvelope,
  HiOutlinePaperClip,
  HiOutlinePlus,
  HiOutlineSquares2X2,
} from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import type { CustomerStatus } from "@kan/shared/constants";

import type { RouterOutputs } from "~/utils/api";
import Button from "~/components/Button";
import { PageHead } from "~/components/PageHead";
import PriorityBadge from "~/components/PriorityBadge";
import { usePopup } from "~/providers/popup";
import { useWorkspace } from "~/providers/workspace";
import { api } from "~/utils/api";
import { fieldClassName } from "~/views/domains/components/DomainAccountForm";
import { CustomerDetailPanel } from "./components/CustomerDetailPanel";
import { CustomerForm } from "./components/CustomerForm";
import {
  CUSTOMER_STATUS_COLOURS,
  CUSTOMER_STATUSES,
  customerStatusLabel,
} from "./statuses";

type Customer = RouterOutputs["customer"]["list"][number];
type Columns = Record<CustomerStatus, Customer[]>;

const groupByStatus = (customers: Customer[]): Columns => {
  const columns = Object.fromEntries(
    CUSTOMER_STATUSES.map((status) => [status, [] as Customer[]]),
  ) as Columns;
  for (const customer of customers) columns[customer.status].push(customer);
  for (const status of CUSTOMER_STATUSES)
    columns[status].sort((a, b) => a.index - b.index);
  return columns;
};

const isStatus = (id: unknown): id is CustomerStatus =>
  typeof id === "string" &&
  (CUSTOMER_STATUSES as readonly string[]).includes(id);

const findStatus = (columns: Columns, id: string | number) => {
  if (isStatus(id)) return id;
  return CUSTOMER_STATUSES.find((status) =>
    columns[status].some((customer) => customer.publicId === id),
  );
};

function CustomerCard({
  customer,
  isOverlay,
  onOpen,
}: {
  customer: Customer;
  isOverlay?: boolean;
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={twMerge(
        "flex w-full flex-col gap-1.5 rounded-md border border-light-200 bg-light-50 px-3 py-2 text-left text-sm shadow-sm hover:bg-light-100 dark:border-dark-200 dark:bg-dark-200 dark:hover:bg-dark-300",
        isOverlay && "rotate-1 cursor-grabbing shadow-lg",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="break-words font-medium text-light-1000 dark:text-dark-1000">
          {customer.name}
        </span>
        {customer.code && (
          <span className="flex-shrink-0 rounded bg-light-200 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-light-900 dark:bg-dark-400 dark:text-dark-900">
            {customer.code}
          </span>
        )}
      </div>
      {customer.emails[0] && (
        <span className="flex items-center gap-1 truncate text-xs text-light-900 dark:text-dark-900">
          <HiOutlineEnvelope className="h-3.5 w-3.5 flex-shrink-0" />
          <span className="truncate">{customer.emails[0]}</span>
        </span>
      )}
      {(!!customer.priority ||
        customer.sectionCount > 0 ||
        customer.attachmentCount > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {customer.priority && <PriorityBadge priority={customer.priority} />}
          {customer.sectionCount > 0 && (
            <span
              className="flex items-center gap-0.5 text-[10px] text-light-900 dark:text-dark-900"
              title={t`Information sections`}
            >
              <HiOutlineSquares2X2 className="h-3 w-3" />
              {customer.sectionCount}
            </span>
          )}
          {customer.attachmentCount > 0 && (
            <span
              className="flex items-center gap-0.5 text-[10px] text-light-900 dark:text-dark-900"
              title={t`Files`}
            >
              <HiOutlinePaperClip className="h-3 w-3" />
              {customer.attachmentCount}
            </span>
          )}
        </div>
      )}
    </button>
  );
}

function SortableCustomerCard({
  customer,
  onOpen,
}: {
  customer: Customer;
  onOpen: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: customer.publicId });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={twMerge(isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
    >
      <CustomerCard customer={customer} onOpen={onOpen} />
    </li>
  );
}

function StatusColumn({
  status,
  customers,
  totalCount,
  onOpen,
}: {
  status: CustomerStatus;
  customers: Customer[];
  totalCount: number;
  onOpen: (customerPublicId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      aria-label={customerStatusLabel(status)}
      className={twMerge(
        "flex max-h-full w-72 flex-shrink-0 flex-col rounded-lg bg-light-200 dark:bg-dark-100",
        isOver && "ring-2 ring-light-600 dark:ring-dark-600",
      )}
    >
      <header className="flex items-center gap-2 px-3 py-2.5">
        <span
          className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
          style={{ backgroundColor: CUSTOMER_STATUS_COLOURS[status] }}
        />
        <h2 className="truncate text-sm font-semibold text-light-1000 dark:text-dark-1000">
          {customerStatusLabel(status)}
        </h2>
        <span className="ml-auto text-xs tabular-nums text-light-900 dark:text-dark-900">
          {customers.length === totalCount
            ? totalCount
            : `${customers.length}/${totalCount}`}
        </span>
      </header>
      <SortableContext
        id={status}
        items={customers.map((customer) => customer.publicId)}
        strategy={verticalListSortingStrategy}
      >
        <ul
          ref={setNodeRef}
          className="flex min-h-[3rem] flex-col gap-2 overflow-y-auto px-2 pb-2"
        >
          {customers.map((customer) => (
            <SortableCustomerCard
              key={customer.publicId}
              customer={customer}
              onOpen={() => onOpen(customer.publicId)}
            />
          ))}
        </ul>
      </SortableContext>
    </section>
  );
}

export default function CustomersView() {
  const { workspace } = useWorkspace();
  const isAdmin = workspace.role === "admin";
  const { showPopup } = usePopup();
  const utils = api.useUtils();

  const [search, setSearch] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [selectedPublicId, setSelectedPublicId] = useState<string | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragFromStatus, setDragFromStatus] = useState<CustomerStatus | null>(
    null,
  );

  const enabled =
    isAdmin && !!workspace.publicId && workspace.publicId.length >= 12;

  const listInput = { workspacePublicId: workspace.publicId };
  const { data: customers, isLoading } = api.customer.list.useQuery(listInput, {
    enabled,
  });

  // Local copy of the columns so that drag & drop feels instant
  const [columns, setColumns] = useState<Columns>(() => groupByStatus([]));
  useEffect(() => {
    if (customers && !activeId) setColumns(groupByStatus(customers));
  }, [customers, activeId]);

  const onError = () =>
    showPopup({
      header: t`Something went wrong`,
      message: t`Please try again later, or contact customer support.`,
      icon: "error",
    });
  const refresh = () => utils.customer.list.invalidate();

  const createCustomer = api.customer.create.useMutation({
    onSuccess: async ({ publicId }) => {
      setIsCreating(false);
      await refresh();
      setSelectedPublicId(publicId);
      setIsPanelOpen(true);
    },
    onError,
  });
  const moveCustomer = api.customer.move.useMutation({
    onError: async () => {
      onError();
      await refresh();
    },
    onSettled: async (_data, _error, variables) => {
      await Promise.all([
        refresh(),
        utils.customer.byId.invalidate({
          customerPublicId: variables.customerPublicId,
        }),
      ]);
    },
  });

  const query = search.trim().toLocaleLowerCase("tr");
  const matches = (customer: Customer) =>
    !query ||
    [customer.name, customer.code, customer.notes, ...customer.emails].some(
      (value) => value?.toLocaleLowerCase("tr").includes(query),
    );
  // Dragging is disabled while filtering, since positions would be ambiguous
  const isFiltering = query.length > 0;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const activeCustomer = useMemo(
    () =>
      activeId
        ? CUSTOMER_STATUSES.flatMap((status) => columns[status]).find(
            (customer) => customer.publicId === activeId,
          )
        : undefined,
    [activeId, columns],
  );

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragFromStatus(findStatus(columns, active.id) ?? null);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findStatus(columns, active.id);
    const to = findStatus(columns, over.id);
    if (!from || !to || from === to) return;

    setColumns((prev) => {
      const moving = prev[from].find((c) => c.publicId === active.id);
      if (!moving) return prev;
      const target = prev[to];
      const overIndex = target.findIndex((c) => c.publicId === over.id);
      const insertAt = overIndex >= 0 ? overIndex : target.length;
      return {
        ...prev,
        [from]: prev[from].filter((c) => c.publicId !== active.id),
        [to]: [
          ...target.slice(0, insertAt),
          { ...moving, status: to },
          ...target.slice(insertAt),
        ],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const fromStatus = dragFromStatus;
    setActiveId(null);
    setDragFromStatus(null);
    if (!over || !fromStatus) return;

    const status = findStatus(columns, active.id);
    if (!status) return;

    let column = columns[status];
    const oldIndex = column.findIndex((c) => c.publicId === active.id);
    const overIndex = column.findIndex((c) => c.publicId === over.id);
    if (overIndex >= 0 && overIndex !== oldIndex) {
      column = arrayMove(column, oldIndex, overIndex);
      setColumns((prev) => ({ ...prev, [status]: column }));
    }

    const index = column.findIndex((c) => c.publicId === active.id);
    const originalIndex = groupByStatus(customers ?? [])[status].findIndex(
      (c) => c.publicId === active.id,
    );
    // Dropped back where it started
    if (fromStatus === status && originalIndex === index) return;

    moveCustomer.mutate({
      customerPublicId: String(active.id),
      status,
      index,
    });
  };

  if (!isAdmin) {
    return (
      <>
        <PageHead title={t`Customers | ${workspace.name}`} />
        <div className="m-auto max-w-[1100px] p-8 px-5 md:px-28 md:py-12">
          <h1 className="mb-2 font-bold tracking-tight text-neutral-900 dark:text-dark-1000 sm:text-[1.2rem]">
            {t`Customers`}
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
      <PageHead title={t`Customers | ${workspace.name}`} />
      <div className="flex h-full flex-col overflow-hidden p-8 px-5 md:px-10 md:py-12">
        <div className="mb-6 flex w-full flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-bold tracking-tight text-neutral-900 dark:text-dark-1000 sm:text-[1.2rem]">
              {t`Customers`}
            </h1>
            {customers && (
              <p className="text-xs text-light-900 dark:text-dark-900">
                {plural(customers.length, {
                  one: "# customer",
                  other: "# customers",
                })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t`Search name, code, e-mail…`}
              aria-label={t`Search`}
              className={`${fieldClassName} w-60`}
            />
            <Button
              size="sm"
              iconLeft={<HiOutlinePlus />}
              onClick={() => setIsCreating((prev) => !prev)}
            >
              {t`Add customer`}
            </Button>
          </div>
        </div>

        {isCreating && (
          <section className="mb-6 max-w-3xl rounded-lg border border-light-300 bg-light-50 p-4 dark:border-dark-300 dark:bg-dark-50">
            <h2 className="mb-3 text-sm font-semibold text-light-1000 dark:text-dark-1000">
              {t`New customer`}
            </h2>
            <CustomerForm
              isSubmitting={createCustomer.isPending}
              submitLabel={t`Add customer`}
              onCancel={() => setIsCreating(false)}
              onSubmit={(values) =>
                createCustomer.mutateAsync({
                  workspacePublicId: workspace.publicId,
                  ...values,
                })
              }
            />
          </section>
        )}

        {isLoading ? (
          <div className="flex gap-4">
            {CUSTOMER_STATUSES.map((status) => (
              <div
                key={status}
                className="h-64 w-72 flex-shrink-0 animate-pulse rounded-lg bg-light-200 dark:bg-dark-200"
              />
            ))}
          </div>
        ) : (
          <DndContext
            sensors={isFiltering ? [] : sensors}
            collisionDetection={closestCorners}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDragCancel={() => {
              setActiveId(null);
              setDragFromStatus(null);
              if (customers) setColumns(groupByStatus(customers));
            }}
          >
            <div className="flex min-h-0 flex-1 items-start gap-4 overflow-x-auto pb-4">
              {CUSTOMER_STATUSES.map((status) => (
                <StatusColumn
                  key={status}
                  status={status}
                  customers={columns[status].filter(matches)}
                  totalCount={columns[status].length}
                  onOpen={(publicId) => {
                    setSelectedPublicId(publicId);
                    setIsPanelOpen(true);
                  }}
                />
              ))}
            </div>
            <DragOverlay>
              {activeCustomer && (
                <CustomerCard customer={activeCustomer} isOverlay />
              )}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      <CustomerDetailPanel
        customerPublicId={selectedPublicId}
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
      />
    </>
  );
}
