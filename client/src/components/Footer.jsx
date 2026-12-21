import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export default function Footer() {
  const { setCurrentView } = useApp();

  return (
    <footer className="border-t border-hairline bg-white py-8 px-4 sm:px-6 lg:px-8 mt-16 text-xs text-secondary">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        
        {/* Brand & Tagline */}
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-extrabold text-[11px]">
            HT
          </div>
          <span className="font-display font-extrabold text-ink text-sm tracking-tight">
            High<span className="text-red-primary">on</span>Tek
          </span>
          <span className="text-muted">•</span>
          <span className="text-muted">1-of-1 Verified PC Hardware</span>
        </div>

        {/* Clean Nav Links */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-secondary">
          <Link 
            to="/" 
            onClick={() => setCurrentView('home')} 
            className="hover:text-red-primary transition-colors"
          >
            Home
          </Link>
          <Link 
            to="/products" 
            onClick={() => setCurrentView('products')} 
            className="hover:text-red-primary transition-colors"
          >
            Products
          </Link>
          <Link 
            to="/wishlist" 
            onClick={() => setCurrentView('wishlist')} 
            className="hover:text-red-primary transition-colors"
          >
            Wishlist
          </Link>
          <Link 
            to="/orders" 
            onClick={() => setCurrentView('orders')} 
            className="hover:text-red-primary transition-colors"
          >
            Orders
          </Link>
          <span className="text-muted">•</span>
          <span className="text-muted">© {new Date().getFullYear()} HighonTek</span>
        </div>

      </div>
    </footer>
  );
}
