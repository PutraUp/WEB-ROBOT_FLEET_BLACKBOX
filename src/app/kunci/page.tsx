import type { Metadata } from "next";
import { PublicKeyVaultStudio } from "@/components/crypto/PublicKeyVaultStudio";

export const metadata: Metadata = {
  title: "Kunci Publik & Key Vault | Robot Fleet Black Box",
};

export default function KunciPublikPage() {
  return <PublicKeyVaultStudio />;
}
