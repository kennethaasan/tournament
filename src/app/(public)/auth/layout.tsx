import { SiteNavbar } from "@/ui/components/site-navbar";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteNavbar layout="auth" />
      {children}
    </>
  );
}
