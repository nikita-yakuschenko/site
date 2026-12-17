import type { Metadata } from "next";
import { MortgageProgramPage } from "../../components/mortgage-program-page";
import { copy } from "../../lib/copy";
import { mortgageTitle } from "../../lib/mortgage";

export const metadata: Metadata = {
  title: mortgageTitle("family"),
  description: copy.mortgageLead,
  alternates: { canonical: '/family-mortgage' },
};

export default function Page() {
  return <MortgageProgramPage programId="family" />;
}
