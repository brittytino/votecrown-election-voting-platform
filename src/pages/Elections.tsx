import { useState } from "react";
import { can } from "@shared/types";
import { useApi, useAppState, type ElectionListItem } from "@/lib/api";
import { Card, Empty, Header, LinkButton, Loading, Problem, Tabs } from "@/ui";
import { Row } from "./Home";

export default function Elections() {
  const { data: s } = useAppState();
  const { data, error, refetch } = useApi<ElectionListItem[]>("/elections", { every: 30_000 });
  const [tab, setTab] = useState<"now" | "past">("now");
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Loading />;
  const past = (e: ElectionListItem) => ["published", "cancelled"].includes(e.phase);
  const list = data.filter((e) => e.phase !== "draft" && past(e) === (tab === "past"));
  return <><Header title="Elections">{can(s?.user?.role, "elections") && s?.user?.via !== "code" && <LinkButton to="/manage/new" tone="marigold">New election</LinkButton>}</Header>
    <Tabs value={tab} onChange={setTab} tabs={[{ id: "now", label: "Now and next" }, { id: "past", label: "Finished" }]} />
    <Card>{list.length ? <ul className="divide-y-2 divide-line">{list.map((e) => <Row key={e.id} e={e} />)}</ul> : <Empty title={tab === "now" ? "No elections right now" : "Nothing finished yet"}><p>{tab === "now" ? "When one opens for nominations or voting, it'll be here." : "Results stay here once they're declared."}</p></Empty>}</Card></>;
}
