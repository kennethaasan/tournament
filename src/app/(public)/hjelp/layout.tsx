import { SiteNavbar } from "@/ui/components/site-navbar";

export default function HelpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteNavbar layout="public" />
      {children}
    </>
  );
}
