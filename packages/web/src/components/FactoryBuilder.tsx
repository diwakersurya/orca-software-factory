import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import {
  type FactoryConfig,
  type FactoryRecord,
  type StageId,
  factoryConfigSchema,
} from "@orca-software-factory/core/schema";
import {
  ArrowLeft,
  Download,
  FileCode2,
  FolderGit2,
  Play,
  Rocket,
  Save,
  ScrollText,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { type CompiledPreview, type DiscoveryData, api } from "../api.ts";
import {
  useApplyFactory,
  useDeleteFactory,
  useExportFactory,
  useRunFactory,
  useSaveFactory,
} from "../queries.ts";
import { StageEditorPanels } from "./StageEditorPanels.tsx";
import { StageStrip } from "./StageStrip.tsx";
import { SYNC_STATUS_ICONS } from "./icons.tsx";

const STATUS_BADGE: Record<
  FactoryRecord["status"],
  { label: string; variant: "success" | "warning" | "neutral" | "info" }
> = {
  in_sync: { label: "In Sync with Orca", variant: "success" },
  drifted: { label: "Drifted — Apply Needed", variant: "warning" },
  not_deployed: { label: "Not Deployed", variant: "neutral" },
  paused: { label: "Paused", variant: "info" },
};

export function FactoryBuilder({
  record,
  discovery,
  onBack,
  onNotify,
}: {
  record: FactoryRecord;
  discovery?: DiscoveryData;
  onBack: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [draft, setDraft] = useState<FactoryConfig>(record.config);
  const [activeStage, setActiveStage] = useState<StageId>("intake");
  const [preview, setPreview] = useState<CompiledPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const saveMutation = useSaveFactory();
  const applyMutation = useApplyFactory();
  const runMutation = useRunFactory();
  const exportMutation = useExportFactory();
  const deleteMutation = useDeleteFactory();

  const validation = factoryConfigSchema.safeParse(draft);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(record.config);
  const badge = STATUS_BADGE[record.status];
  const StatusIcon = SYNC_STATUS_ICONS[record.status];

  const handleSave = () => {
    if (!validation.success) {
      onNotify(validation.error.issues[0]?.message ?? "Invalid configuration", true);
      return;
    }
    saveMutation.mutate(validation.data, {
      onSuccess: () => onNotify("Factory configuration saved."),
      onError: (e) => onNotify(e.message, true),
    });
  };

  const handlePreview = async () => {
    if (!validation.success) {
      onNotify(validation.error.issues[0]?.message ?? "Fix validation errors first", true);
      return;
    }
    setPreviewLoading(true);
    try {
      const compiled = await api.previewFactory(validation.data);
      setPreview(compiled);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : String(e), true);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleApply = async () => {
    if (!validation.success) {
      onNotify(validation.error.issues[0]?.message ?? "Invalid configuration", true);
      return;
    }
    try {
      if (isDirty) {
        await saveMutation.mutateAsync(validation.data);
      }
      const res = await applyMutation.mutateAsync(draft.id);
      onNotify(`Applied to Orca (automation ${res.automationId ?? "updated"}).`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : String(e), true);
    }
  };

  const handleExport = () => {
    exportMutation.mutate(draft.id, {
      onSuccess: (res) => onNotify(`Exported to ${res.path}`),
      onError: (e) => onNotify(e.message, true),
    });
  };

  const handleDelete = () => {
    deleteMutation.mutate(
      { id: draft.id, removeFromOrca: true },
      {
        onSuccess: () => {
          onNotify(`Deleted factory '${draft.name}'.`);
          onBack();
        },
        onError: (e) => onNotify(e.message, true),
      },
    );
  };

  return (
    <VStack gap={4}>
      <HStack justify="between" align="center" wrap="wrap" gap={3}>
        <HStack gap={2} align="center" wrap="wrap">
          <Button label="Fleet" icon={<ArrowLeft size={16} />} variant="ghost" onClick={onBack} />
          <Heading level={2}>{draft.name}</Heading>
          <Badge label={badge.label} icon={<StatusIcon size={12} />} variant={badge.variant} />
          {record.hasRepoFile && (
            <Badge label=".orca-factory.yaml" icon={<FileCode2 size={12} />} variant="neutral" />
          )}
        </HStack>

        <HStack gap={2} wrap="wrap">
          <Button
            label="Preview CLI"
            icon={<Terminal size={15} />}
            variant="secondary"
            isLoading={previewLoading}
            onClick={handlePreview}
          />
          <Button
            label="Export YAML"
            icon={<Download size={15} />}
            variant="secondary"
            isDisabled={!draft.repo.localPath}
            isLoading={exportMutation.isPending}
            onClick={handleExport}
          />
          <Button
            label="Save"
            icon={<Save size={15} />}
            variant="secondary"
            isDisabled={!isDirty || !validation.success}
            isLoading={saveMutation.isPending}
            onClick={handleSave}
          />
          <Button
            label="Apply to Orca"
            icon={<Rocket size={15} />}
            variant="primary"
            isDisabled={!validation.success}
            isLoading={applyMutation.isPending}
            onClick={handleApply}
          />
          {record.sync.orcaAutomationId && (
            <Button
              label="Run Now"
              icon={<Play size={15} />}
              variant="secondary"
              isLoading={runMutation.isPending}
              onClick={() =>
                runMutation.mutate(draft.id, {
                  onSuccess: () => onNotify("Triggered immediate run in Orca."),
                  onError: (e) => onNotify(e.message, true),
                })
              }
            />
          )}
        </HStack>
      </HStack>

      {!validation.success && (
        <Banner
          status="error"
          title={validation.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" · ")}
        />
      )}

      <StageStrip config={draft} activeStage={activeStage} onSelect={setActiveStage} />

      <StageEditorPanels
        stage={activeStage}
        config={draft}
        discovery={discovery}
        onChange={setDraft}
      />

      <HStack justify="between" align="center">
        <HStack gap={1} align="center">
          <FolderGit2 size={14} />
          <Text size="sm" color="secondary">
            Repo selector: {draft.repo.orcaSelector}
            {draft.repo.localPath ? ` · ${draft.repo.localPath}` : ""}
          </Text>
        </HStack>
        <Button
          label="Delete Factory"
          icon={<Trash2 size={14} />}
          variant="ghost"
          isLoading={deleteMutation.isPending}
          onClick={handleDelete}
        />
      </HStack>

      {preview && (
        <Dialog isOpen onOpenChange={(open) => !open && setPreview(null)} width={760}>
          <DialogHeader title="Compiled Orca Automation Preview" onOpenChange={() => setPreview(null)} />
          <VStack gap={3} paddingInline={4} paddingBlockEnd={4}>
            {preview.warnings.length > 0 && (
              <Banner status="warning" title={preview.warnings.join(" | ")} />
            )}
            <VStack gap={1}>
              <HStack gap={1} align="center">
                <Terminal size={14} />
                <Text weight="semibold" size="sm">
                  Orca CLI Command
                </Text>
              </HStack>
              <pre className="factory-code">{preview.shellPreview}</pre>
            </VStack>
            {preview.precheckCommand && (
              <VStack gap={1}>
                <HStack gap={1} align="center">
                  <Search size={14} />
                  <Text weight="semibold" size="sm">
                    Precheck Command
                  </Text>
                </HStack>
                <pre className="factory-code">{preview.precheckCommand}</pre>
              </VStack>
            )}
            <VStack gap={1}>
              <HStack gap={1} align="center">
                <ScrollText size={14} />
                <Text weight="semibold" size="sm">
                  Compiled 9-Stage Prompt
                </Text>
              </HStack>
              <pre className="factory-code">{preview.prompt}</pre>
            </VStack>
            <HStack justify="end" gap={2}>
              <Button label="Close" variant="secondary" onClick={() => setPreview(null)} />
              <Button
                label="Apply to Orca"
                icon={<Rocket size={15} />}
                variant="primary"
                isLoading={applyMutation.isPending}
                onClick={() => {
                  setPreview(null);
                  handleApply();
                }}
              />
            </HStack>
          </VStack>
        </Dialog>
      )}
    </VStack>
  );
}
