import { Coffee, Croissant } from "lucide-react";
import ModuleDashboard from "@/components/module-dashboard";
import { getCafeDashboard } from "@/services/cafe-api";

export default function CafeDashboard() {
  return (
    <ModuleDashboard
      eyebrow="Cafe"
      title="Cafe Dashboard"
      subtitle="Overview of menu items, transactions, and revenue"
      fetcher={getCafeDashboard}
      stats={[
        { icon: Coffee, label: "Coffee Items", field: "totalCoffeeItems", color: "#d97706" },
        { icon: Croissant, label: "Breakfast Items", field: "totalBreakfastItems", color: "#f97316" },
      ]}
    />
  );
}
