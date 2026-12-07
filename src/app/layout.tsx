import type { Metadata } from "next";
import { NivaProvider } from "@/components/NivaProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "NIVA — Your little companion for everyday progress",
  description:
    "An AI-powered personal ADHD companion & habit management platform designed to help you remember, begin, and reflect with calm.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F5E9E7] text-[#343434] antialiased selection:bg-[#ECC5C6] selection:text-[#343434]">
        <NivaProvider>{children}</NivaProvider>
      </body>
    </html>
  );
}
