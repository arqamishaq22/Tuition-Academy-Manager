export const metadata = {
  title: "Dashboard",
  description:
    "Tuition academy overview, daily attendance stats, fee collections, and urgent notices.",
};

export default function DashboardSubLayout({ children }) {
  return <div className="w-full">{children}</div>;
}

