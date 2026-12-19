"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Alert, App, Button, Input, Popconfirm, Segmented, Tooltip, theme, type GetRef } from "antd";
import { ClearOutlined, CopyOutlined, DownloadOutlined, InfoCircleOutlined, PartitionOutlined, SaveOutlined } from "@ant-design/icons";
import { useTranslations } from "next-intl";
import StatsFooter from "@/app/components/StatsFooter";
import { useCopyToClipboard } from "@/app/hooks/useCopyToClipboard";
import { useFileExport } from "@/app/hooks/useFileExport";
import { useLocalStorage } from "@/app/hooks/useLocalStorage";
import { usePresetCollection } from "@/app/hooks/usePresetCollection";
import { useTextStats } from "@/app/hooks/useTextStats";
import { parseEscapeChars } from "@/app/utils";
import styles from "./braceExpander.module.css";
import { expand, MAX_EXPANSIONS, type ExpandOrder, type ZipAlign } from "./expand";
import { ASSEMBLY_PRESETS, EXAMPLE_TEMPLATES, hasUnclosedBrace, LIMIT_EXAMPLE, matchAssemblyPreset, ORDER_OPTIONS, SYNTAX_SNIPPETS, ZIP_ALIGN_OPTIONS } from "./presets";

const { TextArea } = Input;

const countFormatter = new Intl.NumberFormat("en-US");
const JSON_ARRAY_PRESET = "formatJsonArray";

const BraceExpander = () => {
  const t = useTranslations("BraceExpander");
  const tCommon = useTranslations("common");
  const { copyToClipboard } = useCopyToClipboard();
  const exportFile = useFileExport();
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const [template, setTemplate] = useLocalStorage("brace-expander-template", "");
  const [order, setOrder] = useLocalStorage<ExpandOrder>("brace-expander-order", "interleave");
  const [zipAlign, setZipAlign] = useLocalStorage<ZipAlign>("brace-expander-zipAlign", "truncate");
  const [lineSeparator, setLineSeparator] = useLocalStorage("brace-expander-lineSeparator", "\\n");
  const [prefix, setPrefix] = useLocalStorage("brace-expander-prefix", "");
  const [suffix, setSuffix] = useLocalStorage("brace-expander-suffix", "");
  // Legacy saved wrappers do not distinguish the preset from hand-written delimiters.
  const [jsonArraySelected, setJsonArraySelected] = useLocalStorage("brace-expander-jsonArraySelected", false);

  // 历史 = 命名预设集合，「名字」就是模板本身。usePresetCollection 带坏行清洗，
  // localStorage 被手改过也不会让整页崩。
  const history = usePresetCollection<{ id: string; name: string }>("brace-expander-history", "brace-expander-activeHistoryId");

  const matchedHistoryItem = useMemo(
    () => history.items.find((h) => h.name === template),
    [history.items, template],
  );
  const currentHistoryId =
    matchedHistoryItem?.id ||
    (history.activeId && history.items.some((h) => h.id === history.activeId && h.name === template) ? history.activeId : "");

  // 点语法芯片插到模板光标处：需拿到 textarea DOM 读/写选区
  const templateRef = useRef<GetRef<typeof TextArea>>(null);
  const pendingCaret = useRef<number | null>(null);

  const getTemplateEl = (): HTMLTextAreaElement | null => templateRef.current?.resizableTextArea?.textArea ?? null;

  const insertSnippet = (snippet: string) => {
    const el = getTemplateEl();
    const focused = !!el && document.activeElement === el;
    const start = focused ? el.selectionStart : template.length;
    const end = focused ? el.selectionEnd : template.length;
    pendingCaret.current = start + snippet.length;
    setTemplate(template.slice(0, start) + snippet + template.slice(end));
  };

  useEffect(() => {
    const pos = pendingCaret.current;
    if (pos == null) return;
    pendingCaret.current = null;
    const el = getTemplateEl();
    if (el) {
      el.focus();
      el.setSelectionRange(pos, pos);
    }
  }, [template]);

  // 实时展开。命中上限时返回 { ok:false } —— 明确不生成，而不是静默截断。
  const result = useMemo(() => (template.trim() ? expand(template, { order, zipAlign }) : null), [template, order, zipAlign]);

  const overLimit = result !== null && !result.ok;
  const zipMismatch = result && result.ok ? result.zipMismatch : undefined;
  const canSwitchToZip = useMemo(
    () => overLimit && order !== "zip" && expand(template, { order: "zip", zipAlign }).ok,
    [overLimit, order, template, zipAlign],
  );
  const itemCount = result && result.ok ? result.lines.length : 0;

  const matchedFormat = matchAssemblyPreset(lineSeparator, prefix, suffix);
  const isJsonArray = jsonArraySelected === true && matchedFormat === JSON_ARRAY_PRESET;
  const activeFormat = matchedFormat === JSON_ARRAY_PRESET && !isJsonArray ? "" : matchedFormat;

  const text = useMemo(() => {
    if (!result || !result.ok || result.lines.length === 0) return "";
    if (isJsonArray) return `[${result.lines.map((line) => JSON.stringify(line)).join(", ")}]`;
    return parseEscapeChars(prefix) + result.lines.join(parseEscapeChars(lineSeparator)) + parseEscapeChars(suffix);
  }, [result, isJsonArray, prefix, lineSeparator, suffix]);

  const stats = useTextStats(text);
  const unclosedBrace = useMemo(() => hasUnclosedBrace(template), [template]);
  const activeOrderMeta = ORDER_OPTIONS.find((o) => o.value === order) ?? ORDER_OPTIONS[0];

  const examplePreviews = useMemo(
    () =>
      EXAMPLE_TEMPLATES.map((ex) => {
        const expanded = expand(ex.template, { order, zipAlign });
        const lines = expanded.ok ? expanded.lines : [];
        const previewLines = lines.slice(0, 4);
        const remaining = lines.length - previewLines.length;
        return {
          ...ex,
          preview: remaining > 0 ? [...previewLines, `… (+${remaining})`].join("\n") : previewLines.join("\n"),
        };
      }),
    [order, zipAlign],
  );

  const saveCurrent = () => {
    if (!template.trim()) {
      message.warning(t("emptyTemplate"));
      return;
    }
    if (history.items.some((h) => h.name === template)) {
      message.info(t("alreadyInHistory"));
      return;
    }
    history.add({ id: String(Date.now()), name: template });
    message.success(t("historySaved"));
  };

  const applyAssemblyPreset = (presetKey: string) => {
    const preset = ASSEMBLY_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    setLineSeparator(preset.lineSeparator);
    setPrefix(preset.prefix);
    setSuffix(preset.suffix);
    setJsonArraySelected(preset.key === JSON_ARRAY_PRESET);
  };

  const editAssemblyField = (setField: (value: string) => void, value: string) => {
    if (jsonArraySelected) setJsonArraySelected(false);
    setField(value);
  };

  const loadFromHistory = (id: string, name: string) => {
    setTemplate(name);
    history.setActiveId(id);
  };

  const handleExport = () => {
    if (isJsonArray) {
      void exportFile(text, "expanded.json", "application/json");
    } else {
      void exportFile(text, "expanded.txt");
    }
  };

  return (
    <div className={styles.surface}>
      <div className={styles.workspace}>
        {/* ── Left Pane: Template, Quick Syntax, Order, Output Assembly & Saved ── */}
        <section className={`${styles.pane} ${styles.paneEditor}`}>
          <div className={styles.head}>
            <span className={styles.paneTitle}>
              <span className={styles.titleDot} aria-hidden />
              {t("template")}
            </span>
            <span className={styles.spacer} />
            <span className={styles.tools}>
              <Tooltip title={t("historyTooltip")}>
                <Button
                  type="text"
                  size="small"
                  icon={<SaveOutlined aria-hidden />}
                  onClick={saveCurrent}
                  disabled={!template.trim()}
                  aria-label={t("saveCurrent")}
                >
                  {t("saveCurrent")}
                </Button>
              </Tooltip>
              <Button
                type="text"
                danger
                size="small"
                icon={<ClearOutlined aria-hidden />}
                onClick={() => setTemplate("")}
                disabled={!template}
                aria-label={tCommon("clearAll")}
              >
                {tCommon("clearAll")}
              </Button>
            </span>
          </div>

          <div className={styles.editorBody}>
            <div className={styles.templateBox}>
              <TextArea
                ref={templateRef}
                variant="borderless"
                autoSize={{ minRows: 3, maxRows: 8 }}
                className={styles.area}
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                placeholder={t("templatePlaceholder")}
                dir="auto"
                aria-label={t("template")}
              />
            </div>

            <div className={styles.syntaxRow}>
              {SYNTAX_SNIPPETS.map((item) => (
                <Tooltip
                  key={item.key}
                  title={
                    <div className={styles.tooltipStack}>
                      <span>{t("syntaxInsertHint")}</span>
                      <span className={styles.tooltipCode} dir="ltr">{`${item.snippet} → ${item.preview}`}</span>
                    </div>
                  }
                >
                  <button
                    type="button"
                    className={styles.syntaxChip}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertSnippet(item.snippet)}
                  >
                    <span className={styles.syntaxCode}>{item.snippet}</span>{" "}
                    <span className={styles.syntaxLabel}>{t(item.key)}</span>
                  </button>
                </Tooltip>
              ))}
            </div>

            <p className={styles.hint}>{t("templateHint")}</p>

            {unclosedBrace && (
              <div className={styles.unclosedHint} role="status">
                <InfoCircleOutlined aria-hidden />
                <span>{t("unclosedBraceHint")}</span>
              </div>
            )}

            <div className={styles.subSection}>
              <div className={styles.settingsGroup}>
                <div className={styles.orderRow}>
                  <Tooltip title={t("orderTooltip")}>
                    <span className={`${styles.subTitle} ${styles.helpLabel}`}>{t("order")}</span>
                  </Tooltip>
                  <Segmented
                    size="small"
                    className={styles.orderSegmented}
                    block
                    value={order}
                    onChange={(v) => setOrder(v as ExpandOrder)}
                    options={ORDER_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: (
                        <Tooltip
                          title={
                            <div className={styles.tooltipStack}>
                              <span>{t(opt.hintKey)}</span>
                              <span className={styles.tooltipCode} dir="ltr">{opt.example}</span>
                            </div>
                          }
                        >
                          <span className={styles.segmentedOptionLabel}>{t(opt.labelKey)}</span>
                        </Tooltip>
                      ),
                    }))}
                  />
                </div>

                <p className={styles.orderHint}>
                  <span>{t(activeOrderMeta.hintKey)}</span>
                  <code className={styles.inlineExample} dir="ltr">{activeOrderMeta.example}</code>
                </p>

                {zipMismatch && (
                  <div
                    className={styles.mismatchStrip}
                    style={{ borderInlineStartColor: zipAlign === "truncate" ? token.colorWarning : token.colorPrimary }}
                  >
                    <span className={styles.mismatchText} role="status">
                      {t(
                        zipAlign === "cycle"
                          ? "zipMismatchCycle"
                          : zipAlign === "pad"
                            ? "zipMismatchPad"
                            : "zipMismatchHint",
                        {
                          min: countFormatter.format(zipMismatch.min),
                          max: countFormatter.format(zipMismatch.max),
                        },
                      )}
                    </span>
                    <div className={styles.zipAlignControl}>
                      <span className={styles.zipAlignLabel}>{t("zipAlignLabel")}</span>
                      <Segmented
                        size="small"
                        value={zipAlign}
                        onChange={(v) => setZipAlign(v as ZipAlign)}
                        options={ZIP_ALIGN_OPTIONS.map((opt) => ({
                          value: opt.value,
                          label: (
                            <Tooltip
                              title={
                                <div className={styles.tooltipStack}>
                                  <span>{t(opt.hintKey)}</span>
                                  <span className={styles.tooltipCode} dir="ltr">{opt.example}</span>
                                </div>
                              }
                            >
                              <span className={styles.segmentedOptionLabel}>{t(opt.labelKey)}</span>
                            </Tooltip>
                          ),
                        }))}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className={styles.subDivider} />

              <div className={styles.settingsGroup}>
                <div className={styles.subHeader}>
                  <span className={styles.subTitle}>{t("sectionAssembly")}</span>
                  <div className={styles.presetRow}>
                    {ASSEMBLY_PRESETS.map((preset) => (
                      <Tooltip
                        key={preset.key}
                        title={
                          <div className={styles.tooltipStack}>
                            <span>{t(preset.tooltipKey)}</span>
                            <span className={styles.tooltipCode} dir="ltr">{preset.preview}</span>
                          </div>
                        }
                      >
                        <Button
                          size="small"
                          type={activeFormat === preset.key ? "primary" : "text"}
                          onClick={() => applyAssemblyPreset(preset.key)}
                        >
                          {t(preset.key)}
                        </Button>
                      </Tooltip>
                    ))}
                  </div>
                </div>

                <div className={styles.assemblyFields}>
                  <div className={styles.compactField}>
                    <Tooltip title={t("lineSeparatorTooltip")}>
                      <label htmlFor="be-line-separator" className={`${styles.compactLabel} ${styles.helpLabel}`}>
                        {t("lineSeparator")}
                      </label>
                    </Tooltip>
                    <Input
                      id="be-line-separator"
                      size="small"
                      className={styles.monoInput}
                      value={lineSeparator}
                      onChange={(e) => editAssemblyField(setLineSeparator, e.target.value)}
                      aria-label={t("lineSeparator")}
                    />
                  </div>
                  <div className={styles.compactField}>
                    <Tooltip title={t("prefixTooltip")}>
                      <label htmlFor="be-prefix" className={`${styles.compactLabel} ${styles.helpLabel}`}>
                        {t("prefix")}
                      </label>
                    </Tooltip>
                    <Input
                      id="be-prefix"
                      size="small"
                      className={styles.monoInput}
                      value={prefix}
                      onChange={(e) => editAssemblyField(setPrefix, e.target.value)}
                      aria-label={t("prefix")}
                      allowClear
                    />
                  </div>
                  <div className={styles.compactField}>
                    <Tooltip title={t("suffixTooltip")}>
                      <label htmlFor="be-suffix" className={`${styles.compactLabel} ${styles.helpLabel}`}>
                        {t("suffix")}
                      </label>
                    </Tooltip>
                    <Input
                      id="be-suffix"
                      size="small"
                      className={styles.monoInput}
                      value={suffix}
                      onChange={(e) => editAssemblyField(setSuffix, e.target.value)}
                      aria-label={t("suffix")}
                      allowClear
                    />
                  </div>
                </div>
              </div>
            </div>

            {history.items.length > 0 && (
              <div className={styles.historySection}>
                <Tooltip title={t("historyTooltip")}>
                  <span className={`${styles.fieldLabel} ${styles.helpLabel}`}>{t("history")}</span>
                </Tooltip>
                <div className={styles.historyList} role="list" aria-label={t("history")}>
                  {history.items.map((item) => {
                    const isActive = item.id === currentHistoryId;
                    return (
                      <div
                        key={item.id}
                        role="listitem"
                        className={`${styles.historyChip} ${isActive ? styles.historyChipActive : ""}`}
                      >
                        <button
                          type="button"
                          className={styles.historyChipBtn}
                          title={item.name}
                          onClick={() => loadFromHistory(item.id, item.name)}
                        >
                          {item.name}
                        </button>
                        <Popconfirm title={t("deleteHistoryConfirm")} onConfirm={() => history.remove(item.id)}>
                          <button
                            type="button"
                            className={styles.historyChipRemove}
                            aria-label={t("deleteHistory")}
                          >
                            ×
                          </button>
                        </Popconfirm>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── Right Pane: Live Output / Multi-Scenario Examples / Over-Limit ── */}
        <section className={`${styles.pane} ${styles.paneResult}`}>
          <div className={styles.head}>
            <span className={styles.paneTitle}>
              <span className={styles.titleDotAccent} aria-hidden />
              {tCommon("result")}
            </span>
            {!overLimit && itemCount > 0 && (
              <span className={styles.countBadge}>{t("itemCount", { count: countFormatter.format(itemCount) })}</span>
            )}
            <span className={styles.spacer} />
            {!overLimit && text && (
              <span className={styles.tools}>
                <Button size="small" icon={<CopyOutlined aria-hidden />} onClick={() => copyToClipboard(text)}>
                  {tCommon("copy")}
                </Button>
                <Button type="primary" size="small" icon={<DownloadOutlined aria-hidden />} onClick={handleExport}>
                  {tCommon("exportFile")}
                </Button>
              </span>
            )}
          </div>

          {overLimit ? (
            <div className={styles.stateBody}>
              <Alert
                type="warning"
                showIcon
                title={t("limitTitle")}
                description={t("limitHint", { max: countFormatter.format(MAX_EXPANSIONS) })}
              />
              {canSwitchToZip ? (
                <div className={styles.limitSuggestion}>
                  <span className={styles.limitZipText}>{t("limitZipHint", { mode: t("orderZip") })}</span>
                  <Button size="small" type="primary" onClick={() => setOrder("zip")}>
                    {t("switchToZip", { mode: t("orderZip") })}
                  </Button>
                </div>
              ) : (
                <div className={styles.limitSuggestion}>
                  <span className={styles.exampleLabel}>{tCommon("example")}</span>
                  <code className={styles.limitCode}>{LIMIT_EXAMPLE}</code>
                </div>
              )}
            </div>
          ) : text ? (
            <>
              <div className={styles.resultBody}>
                <TextArea
                  variant="borderless"
                  value={stats.isTooLong ? stats.displayText : text}
                  readOnly
                  dir="ltr"
                  rows={12}
                  className={styles.resultArea}
                  aria-label={tCommon("result")}
                />
              </div>
              <div className={styles.foot}>
                <StatsFooter charCount={stats.charCount} lineCount={stats.lineCount} isReadOnly={stats.isTooLong} />
              </div>
            </>
          ) : (
            <div className={styles.stateBody}>
              <div className={styles.emptyHeader}>
                <span className={styles.emptyBadge} aria-hidden>
                  <PartitionOutlined />
                </span>
                <p className={styles.emptyTitle}>{t("emptyTitle")}</p>
                <p className={styles.emptyHint}>{t("emptyHint")}</p>
              </div>
              <div className={styles.exampleGrid}>
                {examplePreviews.map((ex) => (
                  <button
                    key={ex.key}
                    type="button"
                    className={styles.exampleCard}
                    onClick={() => setTemplate(ex.template)}
                  >
                    <span className={styles.exampleLabel}>{t(ex.key)}</span>
                    <span className={styles.exampleTemplate}>{ex.template}</span>
                    <span className={styles.exampleArrow} aria-hidden>
                      ↓
                    </span>
                    <pre className={styles.exampleOutput}>{ex.preview}</pre>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default BraceExpander;
