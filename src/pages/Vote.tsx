import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { LinkButton } from "@/ui";
import { Booth, ReceiptCard, type Receipt } from "./Booth";

export default function Vote() {
  const { id } = useParams();
  const nav = useNavigate();
  const [r, setR] = useState<Receipt | null>(null);
  if (!id) return <Navigate to="/app" />;
  if (r) return <ReceiptCard r={r}><LinkButton to="/verify" tone="plain">Check my receipt</LinkButton><LinkButton to="/app">Done</LinkButton></ReceiptCard>;
  return <Booth id={id} onDone={setR} onLeave={() => nav(`/app/elections/${id}`)} />;
}
