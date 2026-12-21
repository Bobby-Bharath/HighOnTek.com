import React, { useState } from 'react';
import { X, Plus, Package, ShieldCheck } from 'lucide-react';
import { sound } from '../utils/audio';

export default function NewItemModal({ isOpen, onClose, onCreated }) {
  const [form, setForm] = useState({
    title: '',
    category: 'GPU',
    brand: '',
    sku: `HOT-${Math.floor(1000 + Math.random() * 9000)}`,
    condition_grade: 'PRISTINE',
    asking_price: '',
    original_msrp: '',
    thumbnail: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=800&q=80',
    wear_notes: 'Inspected under 10x magnification. Zero cosmetic flaws. Switches 100% factory crisp.',
    serial_number: `RZ-BENCH-${Math.floor(10000 + Math.random() * 90000)}`,
    specs: {
      sensor: 'PixArt Optical 30K',
      polling_rate: '4000Hz',
      weight: '55g',
      switches: 'Optical Switches'
    },
    inspection_report: {
      sensor_jitter: 'Pass (< 0.2%)',
      click_latency: '0.24ms',
      battery_health: '98%'
    },
    accessories_included: [
      'Original USB-C charging cable',
      'Wireless Dongle',
      'Original retail packaging'
    ]
  });

  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.asking_price) return;

    sound.playMechanicalClick();
    setSubmitting(true);

    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          asking_price: Number(form.asking_price),
          original_msrp: Number(form.original_msrp || form.asking_price * 1.3),
          condition_label: {
            PRISTINE: 'Pristine [A+]',
            NEAR_MINT: 'Near Mint [A]',
            LIGHT_WEAR: 'Light Wear [B+]',
            BATTLE_TESTED: 'Battle Tested [B]'
          }[form.condition_grade]
        })
      });

      if (res.ok) {
        const created = await res.json();
        sound.playSuccessChime();
        onCreated(created);
        onClose();
      }
    } catch (err) {
      console.error('Failed to create item:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-obsidian-deep/85 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl bg-charcoal border border-charcoal-border rounded-xl shadow-2xl p-6 my-auto animate-in zoom-in-95 duration-150">
        
        <div className="flex items-center justify-between pb-4 border-b border-charcoal-border">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyber-red animate-pulse" />
            <h3 className="text-base font-space font-bold text-white uppercase">
              Add Verified Hardware SKU to Stock
            </h3>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="my-4 space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Product Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Razer DeathAdder V3 Pro"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-sm text-white focus:outline-none focus:border-cyber-red font-sans"
              />
            </div>

            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Brand *</label>
              <input
                type="text"
                required
                placeholder="e.g. Razer, Logitech, Wooting"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-sm text-white focus:outline-none focus:border-cyber-red font-sans"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-xs font-mono text-white focus:outline-none focus:border-cyber-red"
              >
                <option value="GPU">GPU</option>
                <option value="CPU">CPU</option>
                <option value="MONITOR">Monitor</option>
                <option value="CHASSIS">Chassis (Tower)</option>
                <option value="PSU">PSU (Powerbox)</option>
                <option value="AUDIO">Audio (DAC/IEM)</option>
                <option value="PERIPHERALS">Peripherals</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Condition Grade</label>
              <select
                value={form.condition_grade}
                onChange={(e) => setForm({ ...form, condition_grade: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-xs font-mono text-white focus:outline-none focus:border-cyber-red"
              >
                <option value="PRISTINE">Pristine [A+]</option>
                <option value="NEAR_MINT">Near Mint [A]</option>
                <option value="LIGHT_WEAR">Light Wear [B+]</option>
                <option value="BATTLE_TESTED">Battle Tested [B]</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Custom SKU</label>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-xs font-mono text-white focus:outline-none focus:border-cyber-red"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Asking Price (₹ INR) *</label>
              <input
                type="number"
                required
                placeholder="e.g. 8999"
                value={form.asking_price}
                onChange={(e) => setForm({ ...form, asking_price: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-base font-space font-bold text-white focus:outline-none focus:border-cyber-red"
              />
            </div>

            <div>
              <label className="text-xs font-mono text-zinc-400 block mb-1">Original MSRP (₹ INR)</label>
              <input
                type="number"
                placeholder="e.g. 13999"
                value={form.original_msrp}
                onChange={(e) => setForm({ ...form, original_msrp: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-base font-space text-zinc-400 focus:outline-none focus:border-cyber-red"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-mono text-zinc-400 block mb-1">Image Thumbnail URL</label>
            <input
              type="text"
              value={form.thumbnail}
              onChange={(e) => setForm({ ...form, thumbnail: e.target.value })}
              className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyber-red"
            />
          </div>

          <div>
            <label className="text-xs font-mono text-zinc-400 block mb-1">Physical Wear Notes</label>
            <textarea
              rows={2}
              value={form.wear_notes}
              onChange={(e) => setForm({ ...form, wear_notes: e.target.value })}
              className="w-full px-3 py-2 bg-charcoal-elevated border border-charcoal-border rounded-lg text-xs font-sans text-white focus:outline-none focus:border-cyber-red"
            />
          </div>

          <div className="pt-2 border-t border-charcoal-border flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-charcoal hover:bg-zinc-800 text-xs font-mono text-zinc-400"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-cyber-red hover:bg-cyber-crimson text-white font-space font-bold text-xs uppercase tracking-wider shadow-glow-red flex items-center space-x-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{submitting ? 'Registering...' : 'Register Verified SKU'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
