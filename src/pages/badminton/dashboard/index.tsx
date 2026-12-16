import { Trophy, Users } from "lucide-react";
import ModuleDashboard from "@/components/module-dashboard";
import { getBadmintonDashboard } from "@/services/badminton-api";

export default function BadmintonDashboard() {
  return (
    <ModuleDashboard
      eyebrow="Badminton"
      title="Badminton Dashboard"
      subtitle="Overview of courts, bookings, and revenue"
      fetcher={getBadmintonDashboard}
      stats={[
        { icon: Trophy, label: "Courts", field: "totalCourts", color: "#8b5cf6" },
        { icon: Users, label: "Upcoming Guests", field: "upcomingGuestsCount", color: "#2563eb" },
      ]}
    />
  );
}
