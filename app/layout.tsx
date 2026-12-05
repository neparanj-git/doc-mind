import type { Metadata } from "next";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css";
import "./globals.css";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "DocMind — Find the answer in your documents",
  description: "Upload a PDF, ask a question, and see the source passage behind the answer.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        {children}
        <Toaster 
          position="top-right"
          toastOptions={{
            style: {
              background: '#0f1535',
              color: '#ffffff',
              border: '1px solid rgba(6, 182, 212, 0.2)',
            },
            success: {
              style: {
                background: '#0f1535',
                borderColor: '#06b6d4',
              },
            },
            error: {
              style: {
                background: '#0f1535',
                borderColor: '#ef4444',
              },
            },
          }}
        />
      </body>
    </html>
  );
}
