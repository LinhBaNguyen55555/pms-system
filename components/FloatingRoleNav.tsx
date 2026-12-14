'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Tooltip } from 'antd';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';

export interface RoleNavTabItem {
  key: string;
  label: string;
  icon: LucideIcon;
  count?: number | null;
}

interface FloatingRoleNavProps {
  tabs: RoleNavTabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  anchorRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Thanh điều hướng thả nổi dạng macOS Dock ở cuối màn hình khi người dùng cuộn xuống,
 * kèm nút cuộn nhanh về đầu trang. Áp dụng đồng bộ cho cả 3 vai trò HR, Manager và Employee.
 */
export default function FloatingRoleNav({
  tabs,
  activeKey,
  onSelect,
  anchorRef,
}: FloatingRoleNavProps) {
  const [visible, setVisible] = useState(false);
  const [scrollEdge, setScrollEdge] = useState({ left: false, right: false });
  const stripRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    let rafId = 0;

    const updateVisibility = () => {
      rafId = 0;
      const anchor = anchorRef.current;
      if (!anchor) {
        setVisible(false);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      // Hiện thanh nổi khi thanh tab gốc đã trôi khuất dưới Header (68px)
      setVisible(rect.bottom < 74);
    };

    const scheduleCheck = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateVisibility);
    };

    scheduleCheck();
    window.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', scheduleCheck, { passive: true });

    const observer =
      typeof ResizeObserver !== 'undefined' && anchorRef.current
        ? new ResizeObserver(scheduleCheck)
        : null;
    if (observer && anchorRef.current) {
      observer.observe(anchorRef.current);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleCheck);
      window.removeEventListener('resize', scheduleCheck);
      observer?.disconnect();
    };
  }, [anchorRef, tabs]);

  useEffect(() => {
    if (!visible) return;
    let rafId = 0;

    const updateEdges = () => {
      const el = stripRef.current;
      if (!el) return;
      const canLeft = el.scrollLeft > 4;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setScrollEdge((prev) =>
        prev.left === canLeft && prev.right === canRight ? prev : { left: canLeft, right: canRight }
      );
    };

    const scheduleEdges = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(updateEdges);
    };

    const activeBtn = btnRefs.current[activeKey];
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    scheduleEdges();

    const strip = stripRef.current;
    strip?.addEventListener('scroll', scheduleEdges, { passive: true });
    window.addEventListener('resize', scheduleEdges, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      strip?.removeEventListener('scroll', scheduleEdges);
      window.removeEventListener('resize', scheduleEdges);
    };
  }, [visible, activeKey, tabs]);

  const scrollStripBy = (delta: number) => {
    stripRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleSelectTab = (key: string) => {
    onSelect(key);
    const anchor = anchorRef.current;
    if (anchor) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (tabs.length === 0) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.nav
          aria-label="Thanh điều hướng nhanh dạng Dock ở cuối màn hình"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.96 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 w-fit max-w-[calc(100vw-24px)] md:max-w-[min(calc(100vw-152px),1240px)]"
        >
          <div className="bg-white/85 backdrop-blur-2xl border border-white/90 ring-1 ring-slate-900/10 shadow-[0_16px_40px_-8px_rgba(15,23,42,0.22),0_4px_14px_-2px_rgba(15,23,42,0.08)] rounded-full px-2 py-1 flex items-center gap-1 max-w-full">
            {scrollEdge.left && (
              <Tooltip title="Cuộn sang trái">
                <button
                  type="button"
                  aria-label="Cuộn thanh điều hướng sang trái"
                  onClick={() => scrollStripBy(-240)}
                  className="w-7 h-7 rounded-full bg-slate-100/90 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </Tooltip>
            )}

            <div
              ref={stripRef}
              className="min-w-0 flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar py-1 px-0.5"
            >
              {tabs.map((tab) => {
                const active = activeKey === tab.key;
                const IconComp = tab.icon;
                return (
                  <button
                    key={tab.key}
                    ref={(el) => {
                      btnRefs.current[tab.key] = el;
                    }}
                    type="button"
                    onClick={() => handleSelectTab(tab.key)}
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap flex items-center gap-1.5 transition-all duration-150 shrink-0 cursor-pointer hover:-translate-y-0.5 active:scale-95 ${
                      active
                        ? 'bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-sm shadow-blue-600/30'
                        : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100/90'
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && tab.count !== null && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                          active ? 'bg-white/25 text-white' : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {scrollEdge.right && (
              <Tooltip title="Cuộn sang phải">
                <button
                  type="button"
                  aria-label="Cuộn thanh điều hướng sang phải"
                  onClick={() => scrollStripBy(240)}
                  className="w-7 h-7 rounded-full bg-slate-100/90 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </Tooltip>
            )}

            <div className="h-6 w-px bg-slate-300/80 mx-1 shrink-0" />

            <Tooltip title="Cuộn lên đầu trang">
              <button
                type="button"
                aria-label="Cuộn lên đầu trang"
                onClick={handleScrollTop}
                className="px-3 py-1.5 rounded-full bg-slate-100/90 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[12px] font-semibold whitespace-nowrap flex items-center gap-1 shrink-0 transition-all duration-150 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Đầu trang</span>
              </button>
            </Tooltip>
          </div>
        </motion.nav>
      )}
    </AnimatePresence>
  );
}
