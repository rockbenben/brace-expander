"use client";

import { useId } from "react";
import { Button } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { useTranslations } from "next-intl";
import { useFileExport } from "@/app/hooks/useFileExport";
import { splitFileName } from "@/app/utils/fileUtils";

type Props = {
  content: string;
  fileName: string;
  mimeType?: string;
  disabled?: boolean;
  showExtension?: boolean;
};

export default function ResultFileExport({ content, fileName, mimeType, disabled, showExtension }: Props) {
  const t = useTranslations("common");
  const exportFile = useFileExport();
  const id = useId();
  return (
    <Button
      type="primary"
      size="small"
      disabled={disabled}
      title={fileName}
      aria-label={t("exportFile")}
      aria-describedby={showExtension ? id : undefined}
      style={{ maxWidth: "100%", height: "auto", minHeight: 24, whiteSpace: "normal", overflowWrap: "anywhere" }}
      icon={<DownloadOutlined aria-hidden />}
      onClick={() => void (mimeType ? exportFile(content, fileName, mimeType) : exportFile(content, fileName))}>
      {t("exportFile")}
      {showExtension && <> <bdi id={id} dir="ltr">{splitFileName(fileName).ext}</bdi></>}
    </Button>
  );
}
