import React from 'react';
import { X, ArrowLeftRight } from 'lucide-react';
import { VENDOR_CHEATSHEET } from '../data/cheatsheet';

interface CheatSheetModalProps {
  open: boolean;
  onClose: () => void;
}

export const CheatSheetModal: React.FC<CheatSheetModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[950] flex items-center justify-center bg-black/25 p-4" onPointerDown={onClose}>
      <div
        className="w-full max-w-4xl rounded-md border border-[#cfd4d9] bg-white shadow-[0_12px_40px_rgba(0,0,0,0.25)] overflow-hidden flex flex-col max-h-[85vh]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e4e7ea] bg-[#f5f6f8]">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#1e88e5]" />
            <h2 className="text-[13.5px] font-medium text-[#2f3437]">
              华为 VRP ↔ 华三 Comware 常用命令对照表
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded text-[#7a828a] hover:bg-[#e2e5e9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto">
          <p className="text-[12px] text-[#5a6067] mb-3">
            两家命令行高度相似，最容易混淆的是接口编号格式与二层 VLAN/Trunk 关键词。终端里输错另一家的语法时，会给出纠错提示。
          </p>

          <div className="rounded border border-[#e4e7ea] overflow-hidden">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#f5f6f8] text-[#5a6067]">
                <tr>
                  <th className="px-3 py-2 font-medium w-24 border-b border-[#e4e7ea]">分类</th>
                  <th className="px-3 py-2 font-medium w-44 border-b border-[#e4e7ea]">操作目标</th>
                  <th className="px-3 py-2 font-medium border-b border-[#e4e7ea]">华为 VRP</th>
                  <th className="px-3 py-2 font-medium border-b border-[#e4e7ea]">华三 Comware</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f2]">
                {VENDOR_CHEATSHEET.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#f5f8fb]">
                    <td className="px-3 py-2 text-[#8a9199]">{row.category}</td>
                    <td className="px-3 py-2 text-[#2f3437]">{row.task}</td>
                    <td className="px-3 py-2 font-mono text-[11.5px]">
                      <span className={row.same ? 'text-[#5a6067]' : 'text-[#c0392b]'}>{row.huawei}</span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11.5px]">
                      <span className={row.same ? 'text-[#5a6067]' : 'text-[#1565c0]'}>{row.h3c}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};