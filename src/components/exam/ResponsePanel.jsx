import React from "react";
import { Bookmark } from "lucide-react";
import JavaCodeArea from "./JavaCodeArea";

export default function ResponsePanel({
  questionNumber,
  partLabel,
  partPrompt,
  partPromptIsHtml,
  value,
  onChange,
  onBlur
}) {
  return (
    <div className="flex flex-col bg-white" style={{ height: "100%", overflow: "hidden" }}>
      {/* Header */}
      <div className="px-5 pt-5 pb-3 border-b border-slate-100 flex-shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <span className="inline-flex items-center justify-center min-w-8 h-8 px-2 rounded bg-slate-800 text-white text-sm font-bold whitespace-nowrap">
            {questionNumber}{partLabel ? partLabel.toUpperCase() : ""}
          </span>
          <button className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600">
            <Bookmark className="w-3.5 h-3.5" />
            Mark for Review
          </button>
        </div>

        {partLabel && (
          <div className="mb-2">
            <span className="text-sm font-semibold text-slate-800">
              Part {partLabel.toUpperCase()})
            </span>
          </div>
        )}

        {partPrompt && (
          partPromptIsHtml ? (
            <div
              className="text-sm text-slate-600 leading-relaxed prose prose-sm max-w-none quill-render"
              dangerouslySetInnerHTML={{ __html: partPrompt }}
            />
          ) : (
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
              {partPrompt}
            </p>
          )
        )}
      </div>

      {/* Editor area */}
      <div className="p-4 flex-1 min-h-0 flex flex-col">
        <div className="border border-slate-300 rounded flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Toolbar */}
          <div className="bg-slate-50 border-b border-slate-200 px-3 py-1.5 flex-shrink-0">
            <span className="text-xs text-slate-400 font-mono">Java</span>
          </div>

          <JavaCodeArea
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            className="flex-1 min-h-0"
          />
        </div>
      </div>
    </div>
  );
}