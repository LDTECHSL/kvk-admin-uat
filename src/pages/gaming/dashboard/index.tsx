import { Gamepad2, Users } from "lucide-react";
import ModuleDashboard from "@/components/module-dashboard";
import { getGamingDashboard } from "@/services/gaming-api";

export default function GamingDashboard() {
  return (
    <ModuleDashboard
      eyebrow="Gaming"
      title="Gaming Dashboard"
      subtitle="Overview of categories, bookings, and revenue"
      fetcher={getGamingDashboard}
      stats={[
        { icon: Gamepad2, label: "Categories", field: "totalCategories", color: "#10b981" },
        { icon: Users, label: "Upcoming Guests", field: "upcomingGuestsCount", color: "#2563eb" },
      ]}
    />
  );
}
