import type { Editor as TiptapEditor } from "@tiptap/react";
import Mention from "@tiptap/extension-mention";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { twMerge } from "tailwind-merge";

import { checklistMentionToken, checklistTextToHtml } from "@kan/shared/utils";

import type { WorkspaceMember } from "~/components/Editor";
import { getMentionItems, renderMentionSuggestions } from "~/components/Editor";

interface PlainTextEditorProps {
  content: string;
  onChange?: (value: string) => void;
  onBlur?: (value: string) => void;
  onEnter?: (value: string) => void;
  onEscape?: () => void;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  /**
   * Enables "@" member mentions. Mentions are kept in the plain text as
   * `@[Name](memberPublicId)` tokens (see checklistMentions in @kan/shared).
   */
  mentionMembers?: WorkspaceMember[];
}

export default function PlainTextEditor({
  content,
  onChange,
  onBlur,
  onEnter,
  onEscape,
  readOnly = false,
  placeholder,
  className,
  autoFocus = false,
  mentionMembers,
}: PlainTextEditorProps) {
  // Mention support is decided once, since the editor is only created once
  const [mentionsEnabled] = useState(() => mentionMembers !== undefined);
  const mentionMembersRef = useRef(mentionMembers ?? []);
  // While the mention list is open, Enter / Escape / blur belong to it
  const isSuggestingRef = useRef(false);
  // The editor instance, for key handlers created before it exists
  const editorRef = useRef<TiptapEditor | null>(null);
  // Escape discards the edit, so the blur it causes must not report a change
  const isEscapingRef = useRef(false);
  const toEditorContent = (value: string) =>
    mentionsEnabled ? checklistTextToHtml(value) : value;

  const onEnterRef = useRef(onEnter);
  const onEscapeRef = useRef(onEscape);
  const onBlurRef = useRef(onBlur);
  const onChangeRef = useRef(onChange);
  const contentRef = useRef(content);

  useEffect(() => {
    onEnterRef.current = onEnter;
  }, [onEnter]);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);
  useEffect(() => {
    onBlurRef.current = onBlur;
  }, [onBlur]);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    contentRef.current = content;
  }, [content]);
  useEffect(() => {
    mentionMembersRef.current = mentionMembers ?? [];
  }, [mentionMembers]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          bold: false,
          italic: false,
          strike: false,
          code: false,
          codeBlock: false,
          blockquote: false,
          heading: false,
          bulletList: false,
          orderedList: false,
          listItem: false,
          horizontalRule: false,
          hardBreak: false,
        }),
        Placeholder.configure({ placeholder }),
        ...(mentionsEnabled
          ? [
              Mention.configure({
                HTMLAttributes: { class: "mention" },
                suggestion: {
                  char: "@",
                  items: ({ query }: { query: string }) =>
                    getMentionItems(mentionMembersRef.current, query),
                  render: () => {
                    const inner = renderMentionSuggestions();
                    return {
                      ...inner,
                      onStart: (props: unknown) => {
                        isSuggestingRef.current = true;
                        inner.onStart(props);
                      },
                      onExit: () => {
                        isSuggestingRef.current = false;
                        inner.onExit();
                        // A blur skipped while the list was open (e.g. clicking
                        // outside) still needs to be reported
                        setTimeout(() => {
                          const current = editorRef.current;
                          if (
                            current &&
                            !current.isDestroyed &&
                            !current.isFocused
                          )
                            onBlurRef.current?.(current.getText());
                        }, 0);
                      },
                    };
                  },
                },
                // Serialise mentions as tokens so the plain-text title keeps them
                renderText({ node }) {
                  const attrs = node.attrs as {
                    id: string | null;
                    label?: string | null;
                  };
                  return attrs.id
                    ? checklistMentionToken(attrs.id, attrs.label ?? attrs.id)
                    : "";
                },
              }),
            ]
          : []),
      ],
      content: toEditorContent(content),
      editable: !readOnly,
      autofocus: autoFocus ? "end" : false,
      onUpdate: ({ editor }) => onChangeRef.current?.(editor.getText()),
      onBlur: ({ editor }) => {
        if (isSuggestingRef.current || isEscapingRef.current) return;
        onBlurRef.current?.(editor.getText());
      },
      editorProps: {
        handleKeyDown: (_view, event) => {
          if (isSuggestingRef.current) return false;
          if (event.key === "Enter") {
            event.preventDefault();
            onEnterRef.current?.(editorRef.current?.getText().trim() ?? "");
            return true;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            // Reset to original content before calling the callback
            isEscapingRef.current = true;
            editorRef.current?.commands.setContent(
              toEditorContent(contentRef.current),
              false,
            );
            editorRef.current?.commands.blur();
            isEscapingRef.current = false;
            onEscapeRef.current?.();
            return true;
          }
          return false;
        },
        attributes: {
          class: "outline-none focus:outline-none focus-visible:ring-0",
        },
      },
    },
    [],
  );

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    if (content !== editor.getText()) {
      editor.commands.setContent(toEditorContent(content), false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!readOnly);
  }, [readOnly, editor]);

  return (
    <>
      <style jsx global>{`
        .plain-text-editor p.is-empty::before {
          content: attr(data-placeholder);
          float: left;
          height: 0;
          pointer-events: none;
          color: var(--placeholder-color, #9ca3af);
        }
        .plain-text-editor .tiptap p {
          margin: 0 !important;
        }
        .plain-text-editor .mention {
          background-color: rgba(59, 130, 246, 0.1);
          border-radius: 0.25rem;
          padding: 0 0.25rem;
          color: rgb(59, 130, 246);
          font-weight: 500;
        }
      `}</style>
      <EditorContent
        editor={editor}
        className={twMerge("plain-text-editor", className)}
      />
    </>
  );
}
