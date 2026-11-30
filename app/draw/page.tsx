import type { Metadata } from "next";
import DrawBoard from "@/components/DrawBoard";

export const metadata: Metadata = {
  title: "Сәттілік формуласы — ұтыс ойыны",
  robots: { index: false, follow: false },
};

export default function DrawPage() {
  return <DrawBoard />;
}
