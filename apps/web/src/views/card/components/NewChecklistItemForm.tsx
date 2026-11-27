import { t } from "@lingui/core/macro";
import { useRef, useState } from "react";

import { generateUID } from "@kan/shared/utils";

import type { WorkspaceMember } from "~/components/Editor";
import PlainTextEditor from "~/components/PlainTextEditor";
import { usePopup } from "~/providers/popup";
import { api } from "~/utils/api";

interface NewChecklistItemFormProps {
  checklistPublicId: string;
  cardPublicId: string;
  onCancel: () => void;
  readOnly?: boolean;
  workspaceMembers?: WorkspaceMember[];
}

const NewChecklistItemForm = ({
  checklistPublicId,
  cardPublicId,
  onCancel,
  readOnly = false,
  workspaceMembers = [],
}: NewChecklistItemFormProps) => {
  const utils = api.useUtils();
  const { showPopup } = usePopup();

  // Plain text, with member mentions stored as `@[Name](publicId)` tokens
  const [title, setTitle] = useState("");
  const keepOpenRef = useRef(false);

  const addChecklistItemMutation = api.checklist.createItem.useMutation({
    onMutate: async (vars) => {
      await utils.card.byId.cancel({ cardPublicId });
      const previous = utils.card.byId.getData({ cardPublicId });
      const optimisticPublicId = `PLACEHOLDER_${generateUID()}`;

      utils.card.byId.setData({ cardPublicId }, (old) => {
        if (!old) return old as any;
        const placeholder = {
          publicId: optimisticPublicId,
          clientId: optimisticPublicId,
          title: vars.title,
          completed: false,
        };
        const updatedChecklists = old.checklists.map((cl) =>
          cl.publicId === checklistPublicId
            ? { ...cl, items: [...cl.items, placeholder] }
            : cl,
        );
        return { ...old, checklists: updatedChecklists } as typeof old;
      });

      if (keepOpenRef.current) {
        // Clearing the content keeps focus in the editor for the next item
        setTitle("");
      } else {
        onCancel();
      }

      return { previous, optimisticPublicId };
    },
    onSuccess: (result, _vars, context) => {
      if (!context) return;
      utils.card.byId.setData({ cardPublicId }, (old) => {
        if (!old) return old as any;
        const updatedChecklists = old.checklists.map((cl) => ({
          ...cl,
          items: cl.items.map((item) =>
            item.publicId === context.optimisticPublicId
              ? { ...item, publicId: result.publicId }
              : item,
          ),
        }));
        return { ...old, checklists: updatedChecklists } as typeof old;
      });
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous)
        utils.card.byId.setData({ cardPublicId }, ctx.previous);
      showPopup({
        header: t`Unable to add checklist item`,
        message: t`Please try again later, or contact customer support.`,
        icon: "error",
      });
    },
    onSettled: async () => {
      await utils.card.getActivities.invalidate({ cardPublicId });
    },
  });

  const submitIfNotEmpty = (text: string, keepOpen: boolean) => {
    if (readOnly) return;
    keepOpenRef.current = keepOpen;
    const plain = text.trim();
    if (!plain) {
      onCancel();
      return;
    }
    addChecklistItemMutation.mutate({
      checklistPublicId,
      title: plain,
    });
  };

  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <div className="group relative flex min-h-[36px] items-center gap-3 rounded-md py-2 pl-4 hover:bg-light-100 dark:hover:bg-dark-100">
        <label className="relative inline-flex h-[16px] w-[16px] flex-shrink-0 cursor-default items-center justify-center">
          <input
            type="checkbox"
            disabled
            className="peer h-[16px] w-[16px] appearance-none rounded-md border border-light-500 bg-transparent outline-none ring-0 hover:border-light-500 hover:bg-transparent focus:outline-none focus:ring-0 focus-visible:outline-none dark:border-dark-500 dark:hover:border-dark-500"
          />
        </label>
        <div
          id={`checklist-item-input-${checklistPublicId}`}
          className="flex-1 pr-7"
        >
          <PlainTextEditor
            content={title}
            onChange={setTitle}
            onEnter={(text) => submitIfNotEmpty(text, true)}
            onBlur={(text) => submitIfNotEmpty(text, false)}
            onEscape={onCancel}
            readOnly={readOnly}
            autoFocus={!readOnly}
            placeholder={t`Add an item... (type '@' to mention)`}
            mentionMembers={workspaceMembers}
            className="m-0 min-h-[20px] w-full p-0 text-sm leading-5 text-light-900 dark:text-dark-950"
          />
        </div>
      </div>
    </form>
  );
};

export default NewChecklistItemForm;
