import type { Metadata } from "next";
import { PersonnelDashboard } from "./components/personnel-dashboard";

export const metadata: Metadata = {
  title: "人员档案",
  description: "统一维护人员基础资料与联系方式。",
};

export default function Home() {
  return <PersonnelDashboard />;
}
