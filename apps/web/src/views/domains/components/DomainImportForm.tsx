import { plural, t } from "@lingui/core/macro";
import { useMemo, useState } from "react";

import type { DomainAccountValues } from "../utils";
import Button from "~/components/Button";
import { parseClickUpDomainList } from "../utils";
import { fieldClassName } from "./DomainAccountForm";

export function DomainImportForm({
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  isSubmitting: boolean;
  onSubmit: (items: DomainAccountValues[]) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const items = useMemo(() => parseClickUpDomainList(text), [text]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-light-900 dark:text-dark-900">
        {t`Copy the rows from the ClickUp table and paste them below. Expected column order: name, website, domain expiry, domain, hosting, mail, renewal date, price, cost, payment status, notes. Rows that already exist (same name and website) are skipped.`}
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        autoFocus
        placeholder={t`Paste rows here`}
        aria-label={t`Rows to import`}
        className={`${fieldClassName} resize-y font-mono text-xs`}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-light-900 dark:text-dark-900">
          {text.trim()
            ? plural(items.length, {
                one: "# row detected",
                other: "# rows detected",
              })
            : null}
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCancel}
          >
            {t`Cancel`}
          </Button>
          <Button
            size="sm"
            isLoading={isSubmitting}
            disabled={items.length === 0 || isSubmitting}
            onClick={async () => {
              try {
                await onSubmit(items);
                setText("");
              } catch {
                // Errors are surfaced by the mutation's onError popup
              }
            }}
          >
            {t`Import`}
          </Button>
        </div>
      </div>
    </div>
  );
}
