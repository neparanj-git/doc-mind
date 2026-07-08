import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "PDF AI Chatbot - Chat with Your Documents",
  description: "Upload PDFs and get instant answers powered by AI. Fast, accurate, intelligent document analysis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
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