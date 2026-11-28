import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, X } from 'lucide-react';
import { TipWrap } from './Tip';
import { HELP_CHAPTERS, HelpBlock, HelpChapter, chapterById, parentOf, searchChapters } from './helpContent';

/* HCL 帮助窗口式双栏帮助：左目录树 / 搜索，右章节正文，支持前进后退。 */

const BlockView: React.FC<{ block: HelpBlock; onJump: (id: string) => void }> = ({ block, onJump }) => {
  switch (block.t) {
    case 'p':
      return <p className="text-[12.5px] leading-6 text-[#3c4043] mb-2">{block.text}</p>;
    case 'h':
      return <div className="text-[13px] font-medium text-[#1a1d21] mt-3 mb-1">{block.text}</div>;
    case 'ul':
      return (
        <ul className="list-disc pl-5 space-y-1 text-[12.5px] leading-6 text-[#3c4043] mb-2">
          {block.items.map((i, k) => <li key={k}>{i}</li>)}
        </ul>
      );
    case 'ol':
      return (
        <ol className="list-decimal pl-5 space-y-1 text-[12.5px] leading-6 text-[#3c4043] mb-2">
          {block.items.map((i, k) => <li key={k}>{i}</li>)}
        </ol>
      );
    case 'links':
      return (
        <ol className="list-decimal pl-5 space-y-1.5 mb-2">
          {block.items.map((it) => (
            <li key={it.id}>
              <button className="text-[12.5px] text-[#1e88e5] hover:underline" onClick={() => onJump(it.id)}>
                {it.label}
              </button>
            </li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <table className="w-full border-collapse text-[12px] leading-5 text-[#3c4043] mb-3">
          <thead>
            <tr>
              {block.head.map((h, k) => (
                <th key={k} className="border border-[#e4e7ea] bg-[#f5f6f8] px-2 py-1 text-left font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((r, k) => (
              <tr key={k}>
                {r.map((cell, j) => (
                  <td key={j} className="border border-[#e4e7ea] px-2 py-1 align-top">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
  }
};

const TreeNode: React.FC<{
  chapter: HelpChapter;
  depth: number;
  current: string;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onJump: (id: string) => void;
}> = ({ chapter, depth, current, expanded, onToggle, onJump }) => {
  const open = expanded.has(chapter.id);
  const hasKids = !!chapter.children?.length;
  return (
    <div>
      <div className="flex items-center" style={{ paddingLeft: depth * 14 }}>
        <button
          className="w-4 h-5 shrink-0 flex items-center justify-center text-[#7a828a]"
          aria-label={hasKids ? (open ? '折叠' : '展开') : undefined}
          tabIndex={hasKids ? 0 : -1}
          onClick={() => hasKids && onToggle(chapter.id)}
        >
          {hasKids ? <ChevronDown className={`w-3 h-3 transition-transform ${open ? '' : '-rotate-90'}`} /> : null}
        </button>
        <button
          className={`flex-1 text-left text-[12px] py-[3px] px-1.5 rounded truncate ${
            current === chapter.id ? 'bg-[#d7e7fb] text-[#1a56a0] font-medium' : 'text-[#3c4043] hover:bg-[#f2f4f6]'
          }`}
          onClick={() => onJump(chapter.id)}
        >
          {chapter.title}
        </button>
      </div>
      {hasKids && open && chapter.children!.map((k) => (
        <TreeNode key={k.id} chapter={k} depth={depth + 1} current={current} expanded={expanded} onToggle={onToggle} onJump={onJump} />
      ))}
    </div>
  );
};

export const HelpDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [history, setHistory] = useState<string[]>(['welcome']);
  const [idx, setIdx] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['ui']));
  const [tab, setTab] = useState<'toc' | 'search'>('toc');
  const [query, setQuery] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);

  const current = history[idx];
  const chapter = chapterById(current) ?? HELP_CHAPTERS[0];
  const results = useMemo(() => searchChapters(query), [query]);

  const jump = (id: string) => {
    if (!chapterById(id)) return;
    setHistory((h) => [...h.slice(0, idx + 1), id]);
    setIdx((i) => i + 1);
    setExpanded((prev) => {
      const next = new Set(prev);
      let p = parentOf(id);
      while (p) { next.add(p); p = parentOf(p); }
      return next;
    });
    if (contentRef.current) contentRef.current.scrollTop = 0;
  };
  const toggle = (id: string) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const path = useMemo(() => {
    const parts: string[] = [];
    let p: string | null = current;
    while (p) { parts.unshift(chapterById(p)?.title ?? p); p = parentOf(p); }
    return parts.join(' / ');
  }, [current]);

  return (
    <div className="fixed inset-0 z-[950] bg-black/25 flex items-center justify-center" onPointerDown={onClose}>
      <div
        className="bg-white rounded-md border border-[#cfd4d9] shadow-[0_12px_40px_rgba(0,0,0,0.25)] flex flex-col"
        style={{ width: 980, height: 'min(680px, 86vh)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-[#e4e7ea] bg-[#f5f6f8] rounded-t-md">
          <span className="text-[12.5px] font-medium text-[#3c4043]">帮助</span>
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#e2e5e9] text-[#7a828a]" onClick={onClose} aria-label="关闭帮助">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="h-9 shrink-0 flex items-center gap-1 px-2 border-b border-[#e4e7ea]">
          <TipWrap label="后退" disabled={idx === 0}>
            <button
              className="h-7 px-2 flex items-center gap-1 rounded text-[12px] text-[#3c4043] hover:bg-[#f2f4f6] disabled:opacity-40 disabled:hover:bg-transparent"
              disabled={idx === 0}
              onClick={() => { setIdx((i) => Math.max(0, i - 1)); if (contentRef.current) contentRef.current.scrollTop = 0; }}
            >
              <ChevronLeft className="w-3.5 h-3.5" /> 后退
            </button>
          </TipWrap>
          <TipWrap label="前进" disabled={idx >= history.length - 1}>
            <button
              className="h-7 px-2 flex items-center gap-1 rounded text-[12px] text-[#3c4043] hover:bg-[#f2f4f6] disabled:opacity-40 disabled:hover:bg-transparent"
              disabled={idx >= history.length - 1}
              onClick={() => { setIdx((i) => Math.min(history.length - 1, i + 1)); if (contentRef.current) contentRef.current.scrollTop = 0; }}
            >
              <ChevronRight className="w-3.5 h-3.5" /> 前进
            </button>
          </TipWrap>
          <div className="flex-1" />
          <span className="text-[11.5px] text-[#8a9199] truncate px-2">{path}</span>
        </div>
        <div className="flex-1 min-h-0 flex">
          <div className="w-[230px] shrink-0 border-r border-[#e4e7ea] flex flex-col min-h-0">
            <div className="h-8 shrink-0 flex items-end gap-3 px-3 border-b border-[#e4e7ea]">
              {(['toc', 'search'] as const).map((t) => (
                <button
                  key={t}
                  className={`text-[12px] pb-1.5 border-b-2 -mb-px ${tab === t ? 'border-[#1e88e5] text-[#1a56a0] font-medium' : 'border-transparent text-[#5a6067] hover:text-[#1a1d21]'}`}
                  onClick={() => setTab(t)}
                >
                  {t === 'toc' ? '目录' : '搜索'}
                </button>
              ))}
            </div>
            {tab === 'toc' ? (
              <div className="flex-1 overflow-y-auto py-1.5 pr-1">
                {HELP_CHAPTERS.map((c) => (
                  <TreeNode key={c.id} chapter={c} depth={0} current={current} expanded={expanded} onToggle={toggle} onJump={jump} />
                ))}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="p-2 shrink-0">
                  <input
                    autoFocus
                    className="w-full border border-[#cfd4d9] rounded px-2 py-1 text-[12px]"
                    placeholder="输入关键词，如 ospf / 抓包 / 快捷键"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="flex-1 overflow-y-auto px-1 pb-2">
                  {query.trim() === '' ? (
                    <div className="text-[11.5px] text-[#8a9199] px-2 py-1">在全部章节的标题与正文中检索。</div>
                  ) : results.length === 0 ? (
                    <div className="text-[11.5px] text-[#8a9199] px-2 py-1">无匹配章节。</div>
                  ) : (
                    results.map((c) => (
                      <button
                        key={c.id}
                        className={`w-full text-left px-2 py-1 rounded text-[12px] ${current === c.id ? 'bg-[#d7e7fb] text-[#1a56a0]' : 'text-[#3c4043] hover:bg-[#f2f4f6]'}`}
                        onClick={() => jump(c.id)}
                      >
                        {c.title}
                        <span className="block text-[10.5px] text-[#8a9199]">{parentOf(c.id) ? chapterById(parentOf(c.id)!)?.title : '顶级章节'}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <div ref={contentRef} className="flex-1 min-w-0 overflow-y-auto p-4 select-text">
            <div className="text-[15px] font-semibold text-[#1a1d21] border-b border-[#e4e7ea] pb-2 mb-3">{chapter.title}</div>
            {chapter.blocks.map((b, k) => <BlockView key={k} block={b} onJump={jump} />)}
          </div>
        </div>
      </div>
    </div>
  );
};