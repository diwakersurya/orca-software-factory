import { AppShell } from "@astryxdesign/core/AppShell";
import { Banner } from "@astryxdesign/core/Banner";
import { HStack } from "@astryxdesign/core/HStack";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { VStack } from "@astryxdesign/core/VStack";
import * as stylex from "@stylexjs/stylex";
import { Activity, Factory, Layers, LayoutTemplate, Stethoscope } from "lucide-react";
import { useState } from "react";
import { BlueprintsView } from "./components/BlueprintsView.tsx";
import { DoctorView } from "./components/DoctorView.tsx";
import { FactoryBuilder } from "./components/FactoryBuilder.tsx";
import { FleetDashboard } from "./components/FleetDashboard.tsx";
import { RunsView } from "./components/RunsView.tsx";
import {
  useBlueprints,
  useDiscovery,
  useDoctor,
  useFactories,
  useFactory,
  useRuns,
} from "./queries.ts";

type NavTab = "fleet" | "blueprints" | "runs" | "doctor";

const s = stylex.create({
  page: {
    maxWidth: 1240,
    marginInline: "auto",
    padding: "20px 16px 48px",
  },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "var(--factory-accent)",
    color: "#ffffff",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
});

export function App() {
  const [tab, setTab] = useState<NavTab>("fleet");
  const [selectedFactoryId, setSelectedFactoryId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const factoriesQuery = useFactories();
  const factoryDetailQuery = useFactory(selectedFactoryId);
  const discoveryQuery = useDiscovery();
  const blueprintsQuery = useBlueprints();
  const runsQuery = useRuns();
  const doctorQuery = useDoctor();

  const notify = (text: string, isError = false) => {
    setNotice({ text, isError });
  };

  return (
    <AppShell
      topNav={
        <TopNav>
          <HStack gap={2} align="center">
            <span {...stylex.props(s.logoBadge)}>
              <Factory size={17} />
            </span>
            <TopNavHeading heading="Orca Software Factory" />
          </HStack>
          <SegmentedControl
            label="Navigation"
            value={tab}
            onChange={(val) => {
              setSelectedFactoryId(null);
              setTab(val as NavTab);
            }}
          >
            <SegmentedControlItem value="fleet" label="Fleet" icon={<Layers size={15} />} />
            <SegmentedControlItem value="blueprints" label="Blueprints" icon={<LayoutTemplate size={15} />} />
            <SegmentedControlItem value="runs" label="Runs" icon={<Activity size={15} />} />
            <SegmentedControlItem value="doctor" label="Doctor" icon={<Stethoscope size={15} />} />
          </SegmentedControl>
        </TopNav>
      }
    >
      <div {...stylex.props(s.page)}>
        <VStack gap={4}>
          {notice && (
            <Banner
              status={notice.isError ? "error" : "success"}
              title={notice.text}
              isDismissable
              onDismiss={() => setNotice(null)}
            />
          )}

          {tab === "fleet" && selectedFactoryId && factoryDetailQuery.data ? (
            <FactoryBuilder
              key={factoryDetailQuery.data.factory.config.id + JSON.stringify(factoryDetailQuery.data.factory.sync)}
              record={factoryDetailQuery.data.factory}
              discovery={discoveryQuery.data}
              onBack={() => setSelectedFactoryId(null)}
              onNotify={notify}
            />
          ) : tab === "fleet" ? (
            <FleetDashboard
              factories={factoriesQuery.data?.factories ?? []}
              blueprints={blueprintsQuery.data?.blueprints ?? []}
              discovery={discoveryQuery.data}
              onSelectFactory={setSelectedFactoryId}
              onNotify={notify}
            />
          ) : tab === "blueprints" ? (
            <BlueprintsView blueprints={blueprintsQuery.data?.blueprints ?? []} />
          ) : tab === "runs" ? (
            <RunsView
              groups={runsQuery.data?.groups ?? []}
              isFetching={runsQuery.isFetching}
              onRefresh={() => runsQuery.refetch()}
              onNotify={notify}
            />
          ) : (
            <DoctorView
              checks={doctorQuery.data?.checks ?? []}
              isFetching={doctorQuery.isFetching}
              onRefresh={() => doctorQuery.refetch()}
            />
          )}
        </VStack>
      </div>
    </AppShell>
  );
}
