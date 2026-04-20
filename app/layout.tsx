import type { Metadata } from "next";
// Temporarily use system fonts instead of Google Fonts for build compatibility
// import { Poppins } from "next/font/google";
import "@/styles/globals.css";
import { AuthProvider } from "@/context/AuthContext";

// Fallback font configuration
// const poppins = Poppins({
//   variable: "--font-poppins",
//   subsets: ["latin"],
//   display: "swap",
//   weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
// });

export const metadata: Metadata = {
  title: "San Pablo City Dashboard",
  description: "Official website management dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased font-sans">
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}