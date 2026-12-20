import React from 'react';
import { Home, Search, TrendingUp, ClipboardList, User, Sparkles } from 'lucide-react';
import { AppScreen } from '../types';

interface BottomNavProps {
  currentScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentScreen, onNavigate }) => {
  const navItems: { id: AppScreen; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Search },
    { id: 'roadmap', label: 'Roadmap', icon: TrendingUp },
    { id: 'applications', label: 'Apps', icon: ClipboardList },
    { id: 'marga', label: 'Marga', icon: Sparkles },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-xl shadow-[0_-8px_24px_rgba(15,23,42,0.06)]" style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}>
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-1 px-2 pt-2">
        {navItems.map((item) => {
          const isActive = currentScreen === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              aria-label={item.id === "applications" ? "Applications" : item.label}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
              className={`group flex min-w-0 flex-1 flex-col items-center justify-center rounded-lg px-0.5 py-1.5 text-center transition-colors ${
                isActive ? 'text-sky-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                isActive
                  ? 'border-sky-200 bg-sky-50 text-sky-700'
                  : 'border-transparent bg-transparent text-slate-400 group-hover:bg-slate-50'
              }`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className={`mt-1 whitespace-nowrap text-[9px] font-medium tracking-tight sm:text-[10px] sm:tracking-wide ${isActive ? 'text-sky-700' : 'text-slate-500'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
