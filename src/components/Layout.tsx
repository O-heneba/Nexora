import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  Droplets,
  FileText,
  FlaskConical,
  Globe,
  History,
  LayoutDashboard,
  Menu,
  Package,
  Recycle,
  Settings,
  Share2,
  ShoppingCart,
  X,
} from 'lucide-react';
import { ModuleId, OrganiserDatasetState } from '../types/nexora';

interface NavItem {
  id: ModuleId;
  label: string;
  section: 'overview' | 'sectionA' | 'sectionB' | 'system';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', section: 'overview', icon: LayoutDashboard },
  { id: 'global-health', label: 'Global Health Intelligence', section: 'sectionA', icon: Globe },
  { id: 'capacity-strain', label: 'Capacity Strain Monitor', section: 'sectionA', icon: Activity },
  { id: 'pandemic-recovery', label: 'Pandemic Recovery', section: 'sectionA', icon: History },
  { id: 'resource-efficiency', label: 'Resource Efficiency', section: 'sectionA', icon: BarChart3 },
  { id: 'research-model-lab', label: 'Research & Model Lab', section: 'system', icon: FlaskConical },
  { id: 'medicine-inventory', label: 'Medicine Inventory', section: 'sectionB', icon: Package },
  { id: 'procurement', label: 'Procurement Intelligence', section: 'sectionB', icon: ShoppingCart },
  { id: 'clinical-waste', label: 'Clinical Waste', section: 'sectionB', icon: Recycle },
  { id: 'water-energy', label: 'Water and Energy', section: 'sectionB', icon: Droplets },
  { id: 'resource-coordination', label: 'Resource Coordination', section: 'sectionB', icon: Share2 },
  { id: 'reports', label: 'Reports', section: 'system', icon: FileText },
  { id: 'settings', label: 'Settings', section: 'system', icon: Settings },
];

interface LayoutProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  onImportClick: () => void;
  organiserDataset: OrganiserDatasetState | null;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeModule,
  onSelectModule,
  onImportClick,
  organiserDataset,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0];
  const sectionLabel =
    currentItem.section === 'sectionA'
      ? 'Health System Intelligence'
      : currentItem.section === 'sectionB'
      ? 'Hospital Resource Intelligence'
      : currentItem.section === 'system'
      ? 'Reporting & Governance'
      : 'Executive Summary';

  const handleNavigate = (id: ModuleId) => {
    onSelectModule(id);
    setMobileMenuOpen(false);
  };

  const renderNavSection = (title: string | null, section: NavItem['section']) => {
    const items = NAV_ITEMS.filter((i) => i.section === section);
    return (
      <div className="space-y-1">
        {title && (
          <div className="px-3 pt-4 pb-1.5 text-[11px] font-medium text-slate-400 tracking-wide">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors text-left ${
                active
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white">
      <div className="px-5 py-5 border-b border-slate-800/90">
        <div className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
          NEXORA
        </div>
        <p className="text-xs text-slate-300 mt-1 leading-snug">
          Understanding Health Systems. Optimising Resources. Reducing Waste.
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-2" aria-label="Main navigation">
        {renderNavSection(null, 'overview')}
        {renderNavSection('Section A · Health Systems', 'sectionA')}
        {renderNavSection('Section B · Facility Operations', 'sectionB')}
        {renderNavSection('Analytics & Data', 'system')}
      </nav>

      <div className="px-4 py-3.5 border-t border-slate-800/90 text-xs text-slate-300 space-y-1">
        <div className="flex items-center gap-1.5 text-slate-200 font-medium">
          <Building2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span>SDG 12 Decision Support</span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Advisory platform only. All clinical, procurement, and transfer actions require human approval.
        </p>
      </div>
    </div>
  );

  const countryCount = organiserDataset
    ? new Set(organiserDataset.records.map((r) => r.countryName)).size
    : 0;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 p-1.5 text-slate-300 hover:text-white rounded-md"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {sectionLabel}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
              <ClipboardList className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>
                {organiserDataset && organiserDataset.records.length > 0
                  ? `${countryCount} countries · ${
                      organiserDataset.origin === 'organiser'
                        ? 'Organiser CSV'
                        : organiserDataset.origin === 'bundled_synthetic'
                          ? 'Built-in Synthetic Data'
                          : organiserDataset.origin === 'mixed'
                            ? 'Mixed CSV + Synthetic'
                            : 'Synthetic Practice CSV'
                    }`
                  : 'No health dataset loaded'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onImportClick();
                setMobileMenuOpen(false);
              }}
              className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Import CSV Data
            </button>
            {organiserDataset && (
              <button
                type="button"
                onClick={() => handleNavigate('reports')}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Export Reports
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
