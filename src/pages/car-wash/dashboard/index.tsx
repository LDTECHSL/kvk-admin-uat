import { Wrench, PackageCheck } from "lucide-react";
import ModuleDashboard from "@/components/module-dashboard";
import { getCarWashDashboard } from "@/services/car-wash-api";

export default function CarWashDashboard() {
  return (
    <ModuleDashboard
      eyebrow="Car Wash"
      title="Car Wash Dashboard"
      subtitle="Overview of services, packages, and revenue"
      fetcher={getCarWashDashboard}
      stats={[
        { icon: Wrench, label: "Services", field: "totalServices", color: "#2563eb" },
        { icon: PackageCheck, label: "Packages", field: "totalPackages", color: "#8b5cf6" },
      ]}
    />
  );
}
