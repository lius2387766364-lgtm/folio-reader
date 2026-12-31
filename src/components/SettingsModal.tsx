import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Sparkles, KeyRound, FolderOpen } from 'lucide-react';
import type { AiStatus, AppSettings, ReadingTheme, FontFamily } from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
  aiStatus: AiStatus | null;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onChange,
  aiStatus,
}) => {
  const [dataPath, setDataPath] = useState('');

  useEffect(() => {
    if (open) {
      window.folio?.getUserDataPath().then(setDataPath).catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const themes: Array<{ id: ReadingTheme; label: string; bg: string; ink: string }> = [
    { id: 'paper', label: '纸感白', bg: '#ffffff', ink: '#0f172a' },
    { id: 'sepia', label: '护眼宣纸', bg: '#faf6ed', ink: '#2c2419' },
    { id: 'night', label: '夜墨深蓝', bg: '#162033', ink: '#f1f5f9' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border overflow-hidden animate-folio-in"
        style={{
          backgroundColor: 'var(--sheet)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-menu)',
        }}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--chrome)' }}
        >
          <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            阅读与 Gemini 设置
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
            style={{ color: 'var(--ink-subtle)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* AI Engine */}
          <section className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
              AI 引擎（右键解读 / DeepWiki）
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onChange({ aiProvider: 'agy' })}
                className="p-2.5 rounded-xl border text-left cursor-pointer transition-colors"
                style={{
                  borderColor: settings.aiProvider === 'agy' ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: settings.aiProvider === 'agy' ? 'var(--accent-soft)' : 'var(--paper)',
                }}
              >
                <div className="flex items-center gap-1 font-semibold mb-1 text-[11.5px]" style={{ color: 'var(--ink)' }}>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  Antigravity
                </div>
                <div className="text-[10.5px] leading-snug" style={{ color: 'var(--ink-muted)' }}>
                  复用本机 agy，免 Key
                </div>
                <div className="mt-1.5 flex items-center gap-1 text-[10px]">
                  {aiStatus?.agyAvailable ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700 truncate">已检测到</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                      <span className="text-amber-700 truncate">未检测到</span>
                    </>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChange({ aiProvider: 'gemini-api' })}
                className="p-2.5 rounded-xl border text-left cursor-pointer transition-colors"
                style={{
                  borderColor: settings.aiProvider === 'gemini-api' ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: settings.aiProvider === 'gemini-api' ? 'var(--accent-soft)' : 'var(--paper)',
                }}
              >
                <div className="flex items-center gap-1 font-semibold mb-1 text-[11.5px]" style={{ color: 'var(--ink)' }}>
                  <KeyRound className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  Gemini API
                </div>
                <div className="text-[10.5px] leading-snug" style={{ color: 'var(--ink-muted)' }}>
                  Google 接口，仅本地保存
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChange({ aiProvider: 'deepseek-api', deepseekModel: settings.deepseekModel || 'deepseek-flash' })}
                className="p-2.5 rounded-xl border text-left cursor-pointer transition-colors"
                style={{
                  borderColor: settings.aiProvider === 'deepseek-api' ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: settings.aiProvider === 'deepseek-api' ? 'var(--accent-soft)' : 'var(--paper)',
                }}
              >
                <div className="flex items-center gap-1 font-semibold mb-1 text-[11.5px]" style={{ color: 'var(--ink)' }}>
                  <KeyRound className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  DeepSeek API
                </div>
                <div className="text-[10.5px] leading-snug" style={{ color: 'var(--ink-muted)' }}>
                  V4.1 / Pro 直连，仅本地保存
                </div>
              </button>
            </div>

            {settings.aiProvider === 'agy' ? (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Antigravity 模型
                </label>
                <select
                  value={settings.agyModel}
                  onChange={(e) => onChange({ agyModel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--paper)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  {(aiStatus?.agyModels || []).map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
            ) : settings.aiProvider === 'deepseek-api' ? (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                    DeepSeek API Key（仅本地保存）
                  </label>
                  <input
                    type="password"
                    value={settings.deepseekApiKey || ''}
                    onChange={(e) => onChange({ deepseekApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono-code outline-none"
                    style={{
                      backgroundColor: 'var(--paper)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                    模型
                  </label>
                  <select
                    value={
                      !settings.deepseekModel || settings.deepseekModel === 'deepseek-chat'
                        ? 'deepseek-flash'
                        : settings.deepseekModel === 'deepseek-reasoner'
                          ? 'deepseek-v4-pro'
                          : settings.deepseekModel
                    }
                    onChange={(e) => onChange({ deepseekModel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--paper)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  >
                    {(
                      aiStatus?.deepseekApiModels || [
                        { id: 'deepseek-flash', label: 'DeepSeek V4.1 Flash (deepseek-flash) · 极速推荐' },
                        { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro (deepseek-v4-pro) · 旗舰推理' },
                      ]
                    ).map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Gemini API Key（仅本地保存）
                  </label>
                  <input
                    type="password"
                    value={settings.geminiApiKey}
                    onChange={(e) => onChange({ geminiApiKey: e.target.value })}
                    placeholder="AIza..."
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono-code outline-none"
                    style={{
                      backgroundColor: 'var(--paper)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                    模型
                  </label>
                  <select
                    value={settings.geminiModel}
                    onChange={(e) => onChange({ geminiModel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--paper)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  >
                    {(aiStatus?.geminiApiModels || []).map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </section>

          {/* Reading Theme */}
          <section className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
              阅读外观
            </div>
            <div className="grid grid-cols-3 gap-2">
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChange({ theme: t.id })}
                  className="p-2.5 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: t.bg,
                    color: t.ink,
                    borderColor: settings.theme === t.id ? 'var(--accent)' : 'var(--border)',
                    boxShadow: settings.theme === t.id ? '0 0 0 1px var(--accent)' : 'none',
                  }}
                >
                  <span className="text-base font-prose-serif font-semibold">Aa</span>
                  <span className="text-[11px]">{t.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--ink-muted)' }}>
                  正文字体
                </label>
                <div className="flex gap-1.5">
                  {([
                    { id: 'serif', label: '衬线体' },
                    { id: 'sans', label: '无衬线' },
                  ] as Array<{ id: FontFamily; label: string }>).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChange({ fontFamily: f.id })}
                      className="flex-1 py-1.5 rounded-lg border cursor-pointer"
                      style={{
                        borderColor: settings.fontFamily === f.id ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: settings.fontFamily === f.id ? 'var(--accent-soft)' : 'var(--paper)',
                        color: settings.fontFamily === f.id ? 'var(--accent)' : 'var(--ink)',
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--ink-muted)' }}>
                  字号：{settings.fontSize}px
                </label>
                <input
                  type="range"
                  min={13}
                  max={22}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  版心宽度：{settings.fitWidth ? '适应屏幕宽度（100%）' : `${settings.lineWidth}px`}
                </label>
                <button
                  type="button"
                  onClick={() => onChange({ fitWidth: !settings.fitWidth })}
                  className="px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: settings.fitWidth ? 'var(--accent-soft)' : 'transparent',
                    borderColor: settings.fitWidth ? 'var(--accent-border)' : 'var(--border)',
                    color: settings.fitWidth ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                >
                  {settings.fitWidth ? '已开启适宽' : '开启适宽'}
                </button>
              </div>
              <input
                type="range"
                min={640}
                max={1600}
                step={20}
                disabled={Boolean(settings.fitWidth)}
                value={settings.lineWidth}
                onChange={(e) => onChange({ lineWidth: Number(e.target.value), fitWidth: false })}
                className="w-full accent-blue-600 cursor-pointer disabled:opacity-40"
              />
            </div>
          </section>

          {/* Local data info */}
          {dataPath && (
            <section className="pt-3 border-t flex items-start gap-2 text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}>
              <FolderOpen className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div>本地数据（批注、历史、偏好）保存路径：</div>
                <div className="font-mono-code break-all mt-0.5 opacity-80">{dataPath}</div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
