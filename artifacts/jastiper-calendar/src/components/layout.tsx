import { Link, useLocation } from "wouter";
import { LayoutGrid, Users, ShoppingBag, TrendingUp, LogOut, Package, PanelLeftClose, PanelLeftOpen, ShieldCheck, UserCog, CalendarCheck, Menu, X, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useState } from "react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "Beranda", icon: LayoutGrid, adminOnly: true },
  { href: "/jastipers", label: "Daftar Jastiper", icon: Users, adminOnly: false },
  { href: "/rekap", label: "Rekap Produk", icon: ShoppingBag, adminOnly: true },
  { href: "/penjualan", label: "Penjualan", icon: TrendingUp, adminOnly: false },
  { href: "/daily-task", label: "Daily Task", icon: CalendarCheck, adminOnly: true },
  { href: "/fapiao-china", label: "Invoice China", icon: FileText, adminOnly: true },
  { href: "/pengguna", label: "Pengguna", icon: UserCog, adminOnly: true },
];

const APP_NAME = "TRACKER JASTIPER";

export interface LayoutUser {
  id: number;
  email: string;
  role: string;
}

function RoleBadge({ role }: { role: string }) {
  const isAdmin = role === "admin";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide",
        isAdmin ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"
      )}
    >
      {isAdmin && <ShieldCheck className="w-2.5 h-2.5" />}
      {role}
    </span>
  );
}

function SidebarContent({ onNav, expanded = true, user, onLogout, onClose }: { onNav?: () => void; expanded?: boolean; user?: LayoutUser; onLogout?: () => void; onClose?: () => void }) {
  const [location] = useLocation();

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Logo */}
      <div className={cn("py-3 flex items-center gap-3 transition-all duration-300", expanded ? "px-3" : "px-2 justify-center")}>
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
          <Package className="w-4 h-4 text-white" />
        </div>
        {expanded && (
          <div className="flex flex-col overflow-hidden">
            <span className="text-[13px] font-black text-gray-900 leading-tight tracking-tight whitespace-nowrap">{APP_NAME}</span>
            <span className="text-[10px] text-gray-500 font-medium leading-tight mt-0.5">Inventaris</span>
          </div>
        )}
        {onClose && (
          <button
            onClick={onClose}
            aria-label="Tutup menu"
            className="ml-auto w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Divider */}
      <div className={cn("h-px bg-gray-100 mb-3 transition-all duration-300", expanded ? "mx-3" : "mx-2")} />

      {/* Nav items */}
      <nav className={cn("flex flex-col gap-0.5 overflow-y-auto transition-all duration-300", expanded ? "px-3" : "px-2")}>
        {navItems.filter((item) => !item.adminOnly || user?.role === "admin").map((item) => {
          const active = location === item.href || (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} onClick={onNav}>
              <div
                title={!expanded ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 text-[13px] font-semibold cursor-pointer transition-all duration-200 rounded-lg h-11 md:h-10",
                  expanded ? "px-2.5 justify-start" : "px-2.5 justify-center",
                  active
                    ? "bg-blue-600 text-white"
                    : "text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                )}
              >
                <item.icon className="w-[17px] h-[17px] shrink-0" />
                {expanded && <span className="whitespace-nowrap">{item.label}</span>}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Spacer */}
      <div className="flex-1" />

      {/* User */}
      {expanded && user && (
        <div className={cn("px-3 pb-2 transition-all duration-300")}>
          <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-gray-50">
            <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-[11px] font-black shrink-0">
              {user.email.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-gray-700 truncate">{user.email}</p>
              <RoleBadge role={user.role} />
            </div>
          </div>
        </div>
      )}

      {/* Logout */}
      <div className={cn("pb-3 transition-all duration-300", expanded ? "px-3" : "px-2")}>
        <div className="h-px bg-gray-100 mb-3" />
        <button
          onClick={onLogout}
          title={!expanded ? "Keluar" : undefined}
          className={cn(
            "flex items-center gap-3 text-[13px] font-semibold text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-lg h-10 px-2.5 w-full transition-all duration-200",
            expanded ? "justify-start" : "justify-center"
          )}
        >
          <LogOut className="w-[17px] h-[17px] shrink-0" />
          {expanded && <span className="whitespace-nowrap">Keluar</span>}
        </button>
      </div>
    </div>
  );
}

export function Layout({ children, onLogout, user }: { children: React.ReactNode; onLogout?: () => void; user?: LayoutUser }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Desktop sidebar - fixed full height, expand on click */}
      <aside
        className={cn(
          "hidden md:block shrink-0 relative z-30 transition-all duration-300 ease-in-out",
          sidebarExpanded ? "w-[220px]" : "w-[60px]"
        )}
      >
        <div
          className={cn(
            "fixed top-0 left-0 h-screen bg-white border-r border-gray-100 shadow-sm transition-all duration-300 ease-in-out flex flex-col",
            sidebarExpanded ? "w-[220px]" : "w-[60px]"
          )}
        >
          <SidebarContent expanded={sidebarExpanded} user={user} onLogout={onLogout} />

          {/* Toggle button */}
          <button
            onClick={() => setSidebarExpanded(v => !v)}
            aria-label={sidebarExpanded ? "Ciutkan sidebar" : "Perluas sidebar"}
            title={sidebarExpanded ? "Ciutkan sidebar" : "Perluas sidebar"}
            className="absolute top-1/2 -translate-y-1/2 -right-3 z-40 w-6 h-6 rounded-full bg-white border border-gray-200 shadow-md flex items-center justify-center text-gray-500 hover:text-blue-600 hover:border-blue-200 transition-colors"
          >
            {sidebarExpanded ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0 min-h-screen">
        {/* Mobile header */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-white/95 backdrop-blur px-3 md:hidden shadow-sm">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Buka menu" className="h-10 w-10 shrink-0 rounded-xl hover:bg-gray-100">
                <Menu className="h-5 w-5 text-gray-700" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[280px] max-w-[85vw] p-0 bg-white border-r border-gray-100">
              <SidebarContent
                onNav={() => setMobileOpen(false)}
                onClose={() => setMobileOpen(false)}
                expanded
                user={user}
                onLogout={onLogout}
              />
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm sm:text-[15px] font-black tracking-tight text-gray-900 truncate">{APP_NAME}</span>
          </div>
          {user && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide bg-blue-600 text-white">
                {user.role}
              </span>
              <button
                onClick={onLogout}
                aria-label="Keluar"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="w-[17px] h-[17px]" />
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 overflow-auto bg-gray-50">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-8 py-4 sm:py-6 lg:py-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
