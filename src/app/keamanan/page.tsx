import type { Metadata } from "next";
import { SecuritySocStudio } from "@/components/security/SecuritySocStudio";

export const metadata: Metadata = {
  title: "Security Monitoring & IR (sec-0.3) | Robot Fleet Black Box",
};

export default function KeamananPage() {
  return <SecuritySocStudio />;
}
