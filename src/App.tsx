import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { can, type Perm } from "@shared/types";
import { queryClient, useAppState } from "@/lib/api";
import { Empty, LinkButton, Loading, Problem } from "@/ui";
import Shell from "./Shell";
import { ChangePassword, Login, Register, Setup } from "./pages/Auth";
import Portal from "./pages/Portal";
import Home from "./pages/Home";
import Elections from "./pages/Elections";
import ElectionPage from "./pages/ElectionPage";
import Vote from "./pages/Vote";
import Profile from "./pages/Profile";
import League from "./pages/League";
import Panel from "./pages/Panel";
import Verify from "./pages/Verify";
import Kiosk from "./pages/Kiosk";
import Live from "./pages/Live";

const Overview = lazy(() => import("./pages/manage/Overview"));
const NewElection = lazy(() => import("./pages/manage/NewElection"));
const ManageElection = lazy(() => import("./pages/manage/ManageElection"));
const People = lazy(() => import("./pages/manage/People"));
const Audit = lazy(() => import("./pages/manage/Audit"));
const Settings = lazy(() => import("./pages/manage/Settings"));

function Member({ need, bare, children }: { need?: Perm; bare?: boolean; children: ReactNode }) {
  const { data, error, refetch } = useAppState();
  const loc = useLocation();
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Loading />;
  if (!data.user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (data.user.must_change) return <Navigate to="/new-password" replace />;
  if (need && (!can(data.user.role, need) || data.user.via === "code")) return <Shell><Empty mood="guard" title="This area is for staff"><p>{data.user.via === "code" ? "You're signed in with a voting code. Use your password to reach staff tools." : "Your role doesn't include this page."}</p><LinkButton to="/app" className="mt-4">Back home</LinkButton></Empty></Shell>;
  return bare ? <>{children}</> : <Shell><Suspense fallback={<Loading />}>{children}</Suspense></Shell>;
}

function Pages() {
  const { data } = useAppState();
  const loc = useLocation();
  if (data?.setup && loc.pathname !== "/setup") return <Navigate to="/setup" replace />;
  return (
    <Routes>
      <Route path="/" element={<Portal />} />
      <Route path="/setup" element={<Setup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/new-password" element={<ChangePassword />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/kiosk" element={<Kiosk />} />
      <Route path="/live/:id" element={<Live />} />
      <Route path="/app" element={<Member><Home /></Member>} />
      <Route path="/app/elections" element={<Member><Elections /></Member>} />
      <Route path="/app/elections/:id" element={<Member><ElectionPage /></Member>} />
      <Route path="/app/elections/:id/vote" element={<Member bare><Vote /></Member>} />
      <Route path="/app/league" element={<Member><League /></Member>} />
      <Route path="/app/profile" element={<Member><Profile /></Member>} />
      <Route path="/app/panel" element={<Member need="evaluate"><Panel /></Member>} />
      <Route path="/manage" element={<Member need="monitor"><Overview /></Member>} />
      <Route path="/manage/new" element={<Member need="elections"><NewElection /></Member>} />
      <Route path="/manage/elections/:id" element={<Member need="elections"><ManageElection /></Member>} />
      <Route path="/manage/people" element={<Member need="peopleView"><People /></Member>} />
      <Route path="/manage/audit" element={<Member need="audit"><Audit /></Member>} />
      <Route path="/manage/settings" element={<Member need="settings"><Settings /></Member>} />
      <Route path="*" element={<Empty mood="think" title="Nothing at this address"><p>The page may have moved.</p><LinkButton to="/" className="mt-4">Go to the front page</LinkButton></Empty>} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><Pages /></BrowserRouter>
      <Toaster position="top-center" toastOptions={{ classNames: { toast: "!rounded-2xl !border-2 !border-line !bg-panel !font-sans !text-base !text-ink !shadow-none", description: "!text-soft" } }} />
    </QueryClientProvider>
  );
}
