import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import type { FactoryBlueprint } from "@orca-software-factory/core";
import {
  type FactoryRecord,
  applyInstalledAgentDefaults,
  createDefaultFactory,
} from "@orca-software-factory/core/schema";
import { FolderInput, Pause, Play, Plus, Settings2 } from "lucide-react";
import { useState } from "react";
import type { DiscoveryData } from "../api.ts";
import {
  useImportFactory,
  useRunFactory,
  useSaveFactory,
  useToggleFactory,
} from "../queries.ts";

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "factory"
  );
}

const STATUS_STYLE: Record<
  FactoryRecord["status"],
  { label: string; variant: "success" | "warning" | "neutral" | "info" }
> = {
  in_sync: { label: "In Sync", variant: "success" },
  drifted: { label: "Drifted", variant: "warning" },
  not_deployed: { label: "Draft", variant: "neutral" },
  paused: { label: "Paused", variant: "info" },
};

export function FleetDashboard({
  factories,
  blueprints,
  discovery,
  onSelectFactory,
  onNotify,
}: {
  factories: FactoryRecord[];
  blueprints: FactoryBlueprint[];
  discovery?: DiscoveryData;
  onSelectFactory: (id: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [selectedRepoPath, setSelectedRepoPath] = useState("");
  const [customRepoSelector, setCustomRepoSelector] = useState("");
  const [factoryName, setFactoryName] = useState("");
  const [blueprintId, setBlueprintId] = useState(blueprints[0]?.id ?? "solo-issue-to-pr");
  const [importPath, setImportPath] = useState("");

  const saveMutation = useSaveFactory();
  const toggleMutation = useToggleFactory();
  const runMutation = useRunFactory();
  const importMutation = useImportFactory();

  const repoOptions = (discovery?.repos ?? []).map((r) => ({
    value: r.path || r.id,
    label: r.github ? `${r.name} (${r.github})` : r.name,
  }));

  const blueprintOptions = blueprints.map((b) => ({
    value: b.id,
    label: b.name,
  }));

  const handleCreate = () => {
    const matchedRepo = discovery?.repos.find(
      (r) => r.path === selectedRepoPath || r.id === selectedRepoPath,
    );
    const selector =
      matchedRepo?.name
        ? `name:${matchedRepo.name}`
        : customRepoSelector.trim() || "name:my-repo";
    const displayName = factoryName.trim() || matchedRepo?.name || "My Repo Factory";
    const id = slugify(displayName);
    const bp = blueprints.find((b) => b.id === blueprintId);

    const base = createDefaultFactory({
      id,
      name: displayName,
      orcaSelector: selector,
      localPath: matchedRepo?.path ?? "",
      github: matchedRepo?.github ?? "",
    });
    const merged = bp ? { ...base, ...bp.config, id, name: displayName, repo: base.repo } : base;
    const resolved = applyInstalledAgentDefaults(merged, discovery?.agents);

    saveMutation.mutate(resolved, {
      onSuccess: (res) => {
        setCreateOpen(false);
        setFactoryName("");
        setCustomRepoSelector("");
        onNotify(`Created factory '${res.factory.config.name}'.`);
        onSelectFactory(res.factory.config.id);
      },
      onError: (e) => onNotify(e.message, true),
    });
  };

  const handleImport = () => {
    if (!importPath.trim()) return;
    importMutation.mutate(importPath.trim(), {
      onSuccess: (res) => {
        setImportOpen(false);
        setImportPath("");
        onNotify(`Imported '${res.factory.config.name}' from repo.`);
        onSelectFactory(res.factory.config.id);
      },
      onError: (e) => onNotify(e.message, true),
    });
  };

  return (
    <VStack gap={4}>
      <HStack justify="between" align="center" wrap="wrap" gap={2}>
        <VStack gap={1}>
          <Heading level={2}>Repository Factories</Heading>
          <Text size="sm" color="secondary">
            Configure multi-stage Issue → PR pipelines across any Orca-registered repository.
          </Text>
        </VStack>
        <HStack gap={2}>
          <Button
            label="Import YAML"
            icon={<FolderInput size={15} />}
            variant="secondary"
            onClick={() => setImportOpen(true)}
          />
          <Button
            label="New Factory"
            icon={<Plus size={15} />}
            variant="primary"
            onClick={() => setCreateOpen(true)}
          />
        </HStack>
      </HStack>

      {factories.length === 0 ? (
        <Card padding={6}>
          <EmptyState
            title="No software factories configured yet"
            description="Create a factory for any repository registered in Orca, or import an existing .orca-factory.yaml."
            actions={
              <Button
                label="Create your first factory"
                icon={<Plus size={15} />}
                variant="primary"
                onClick={() => setCreateOpen(true)}
              />
            }
          />
        </Card>
      ) : (
        <VStack gap={3}>
          {factories.map((rec) => {
            const st = STATUS_STYLE[rec.status];
            return (
              <Card key={rec.config.id} padding={4}>
                <HStack justify="between" align="center" wrap="wrap" gap={3}>
                  <VStack gap={1}>
                    <HStack gap={2} align="center" wrap="wrap">
                      <Heading level={3}>{rec.config.name}</Heading>
                      <Badge label={st.label} variant={st.variant} />
                      <Badge label={rec.config.intake.source.toUpperCase()} variant="neutral" />
                      <Badge label={rec.config.workspace.isolationTier} variant="info" />
                    </HStack>
                    <Text size="sm" color="secondary">
                      {rec.config.repo.github || rec.config.repo.orcaSelector} · Implementer:{" "}
                      {rec.config.implementer.agent}
                      {rec.config.review.enabled ? ` · Reviewer: ${rec.config.review.agent}` : ""}
                    </Text>
                  </VStack>

                  <HStack gap={2} wrap="wrap">
                    <Button
                      label={rec.config.enabled ? "Pause" : "Resume"}
                      icon={rec.config.enabled ? <Pause size={14} /> : <Play size={14} />}
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        toggleMutation.mutate(
                          { id: rec.config.id, enabled: !rec.config.enabled },
                          {
                            onSuccess: () =>
                              onNotify(rec.config.enabled ? "Factory paused." : "Factory resumed."),
                            onError: (e) => onNotify(e.message, true),
                          },
                        )
                      }
                    />
                    {rec.sync.orcaAutomationId && (
                      <Button
                        label="Run Now"
                        icon={<Play size={14} />}
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          runMutation.mutate(rec.config.id, {
                            onSuccess: () => onNotify(`Started run for '${rec.config.name}'.`),
                            onError: (e) => onNotify(e.message, true),
                          })
                        }
                      />
                    )}
                    <Button
                      label="Configure"
                      icon={<Settings2 size={14} />}
                      variant="primary"
                      size="sm"
                      onClick={() => onSelectFactory(rec.config.id)}
                    />
                  </HStack>
                </HStack>
              </Card>
            );
          })}
        </VStack>
      )}

      {createOpen && (
        <Dialog isOpen onOpenChange={(open) => !open && setCreateOpen(false)} width={540}>
          <DialogHeader title="New Repository Factory" onOpenChange={() => setCreateOpen(false)} />
          <form
            action={() => {
              handleCreate();
            }}
          >
            <VStack gap={3} paddingInline={4} paddingBlockEnd={4}>
              {repoOptions.length > 0 ? (
                <Selector
                  label="Orca repository"
                  options={repoOptions}
                  value={selectedRepoPath}
                  onChange={(v) => {
                    if (!v) return;
                    setSelectedRepoPath(v);
                    const found = discovery?.repos.find((r) => r.path === v || r.id === v);
                    if (found && !factoryName) setFactoryName(found.name);
                  }}
                />
              ) : (
                <TextInput
                  label="Orca repo selector"
                  value={customRepoSelector}
                  onChange={setCustomRepoSelector}
                  placeholder="name:my-repo or path:/abs/path"
                />
              )}
              <TextInput
                label="Factory display name"
                value={factoryName}
                onChange={setFactoryName}
                placeholder="e.g. Core API Factory"
              />
              <Selector
                label="Starter blueprint"
                options={blueprintOptions}
                value={blueprintId}
                onChange={(v) => v && setBlueprintId(v)}
              />
              <HStack justify="end" gap={2}>
                <Button label="Cancel" variant="secondary" onClick={() => setCreateOpen(false)} />
                <Button
                  label="Create Factory"
                  type="submit"
                  variant="primary"
                  isDisabled={!factoryName.trim() && !selectedRepoPath}
                  isLoading={saveMutation.isPending}
                />
              </HStack>
            </VStack>
          </form>
        </Dialog>
      )}

      {importOpen && (
        <Dialog isOpen onOpenChange={(open) => !open && setImportOpen(false)} width={520}>
          <DialogHeader
            title="Import .orca-factory.yaml"
            onOpenChange={() => setImportOpen(false)}
          />
          <form
            action={() => {
              handleImport();
            }}
          >
            <VStack gap={3} paddingInline={4} paddingBlockEnd={4}>
              <TextInput
                label="Repository local path"
                value={importPath}
                onChange={setImportPath}
                placeholder="/path/to/your/repo"
              />
              <HStack justify="end" gap={2}>
                <Button label="Cancel" variant="secondary" onClick={() => setImportOpen(false)} />
                <Button
                  label="Import"
                  type="submit"
                  variant="primary"
                  isDisabled={!importPath.trim()}
                  isLoading={importMutation.isPending}
                />
              </HStack>
            </VStack>
          </form>
        </Dialog>
      )}
    </VStack>
  );
}
