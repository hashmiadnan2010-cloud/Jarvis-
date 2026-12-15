import React, { useEffect, useState } from 'react';
import { Check, FolderLock, ImagePlus, Sparkles, Trash2, User, Users } from 'lucide-react';
import { OwnerPhoto, OwnerProfile } from '../types/jarvis';
import { jarvisAudio } from '../utils/audioFx';
import { saveStoredOwnerProfile } from '../utils/androidBridge';

interface MemoryVaultPanelProps {
  ownerProfile: OwnerProfile;
  onUpdateOwnerProfile: (profile: OwnerProfile) => void;
}

export const MemoryVaultPanel: React.FC<MemoryVaultPanelProps> = ({
  ownerProfile,
  onUpdateOwnerProfile,
}) => {
  const [profileDraft, setProfileDraft] = useState<OwnerProfile>(ownerProfile);
  const [photoLabelInput, setPhotoLabelInput] = useState<string>('');
  const [vaultSavedMsg, setVaultSavedMsg] = useState<string>('');

  useEffect(() => {
    setProfileDraft(ownerProfile);
  }, [ownerProfile]);

  const handleSaveAll = () => {
    const saved = saveStoredOwnerProfile(profileDraft);
    setProfileDraft(saved);
    onUpdateOwnerProfile(saved);
    setVaultSavedMsg('Owner Memory Vault saved!');
    jarvisAudio.playTaskSuccess();
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          const newPhoto: OwnerPhoto = {
            id: `ph-${Date.now()}`,
            label: photoLabelInput.trim() || file.name.replace(/\.[^.]+$/, '') || 'Owner Photo',
            dataUrl,
            addedAt: new Date().toLocaleDateString(),
          };
          const saved = saveStoredOwnerProfile({
            ...profileDraft,
            photos: [newPhoto, ...(profileDraft.photos || [])].slice(0, 12),
          });
          setProfileDraft(saved);
          onUpdateOwnerProfile(saved);
          setPhotoLabelInput('');
          setVaultSavedMsg('Photo saved to Memory Vault!');
          jarvisAudio.playTaskSuccess();
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="glass-silver-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <FolderLock className="w-5 h-5 text-slate-100" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-white">Memory Vault</h2>
            <p className="text-xs text-slate-400">
              Personal identity, family/khandaan details, preferences &amp; owner photos only
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="min-h-[38px] px-3 rounded-xl bg-white/5 border border-white/12 text-xs text-slate-200 flex items-center">
            {profileDraft.photos?.length || 0} Saved Photos
          </span>
          <button
            type="button"
            onClick={handleSaveAll}
            className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Save Vault</span>
          </button>
        </div>
      </div>

      {/* Main Separated Memory Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Identity & Family Tree */}
        <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <Users className="w-4 h-4 text-slate-200" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Identity &amp; Khandaan
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-300" />
                <span>Full Name (पूरा नाम)</span>
              </label>
              <input
                type="text"
                value={profileDraft.fullName}
                onChange={(e) => {
                  setProfileDraft((p) => ({ ...p, fullName: e.target.value }));
                  setVaultSavedMsg('');
                }}
                placeholder="Your full name"
                className="w-full min-h-[44px] bg-black/55 border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">
                Family / Khandaan Name (खानदान)
              </label>
              <input
                type="text"
                value={profileDraft.familyName}
                onChange={(e) => {
                  setProfileDraft((p) => ({ ...p, familyName: e.target.value }));
                  setVaultSavedMsg('');
                }}
                placeholder="Family or Khandaan name"
                className="w-full min-h-[44px] bg-black/55 border border-white/15 rounded-xl px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">
              Family Members &amp; Age Order (परिवार)
            </label>
            <textarea
              rows={3}
              value={profileDraft.familyMembers}
              onChange={(e) => {
                setProfileDraft((p) => ({ ...p, familyMembers: e.target.value }));
                setVaultSavedMsg('');
              }}
              placeholder="Parents, siblings, and family order..."
              className="w-full bg-black/55 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40 leading-relaxed"
            />
          </div>
        </div>

        {/* Preferences, Bio & Personal Notes */}
        <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <Sparkles className="w-4 h-4 text-slate-200" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Preferences, Habits &amp; Bio Notes
            </h3>
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">
              Habits, Age, DOB &amp; Preferences (पसंद व आदतें)
            </label>
            <textarea
              rows={2}
              value={profileDraft.preferences}
              onChange={(e) => {
                setProfileDraft((p) => ({ ...p, preferences: e.target.value }));
                setVaultSavedMsg('');
              }}
              placeholder="e.g. DOB, preferred languages, hobbies..."
              className="w-full bg-black/55 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40 leading-relaxed"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">
              Personal Notes &amp; Context (व्यक्तिगत जानकारी)
            </label>
            <textarea
              rows={3}
              value={profileDraft.notes}
              onChange={(e) => {
                setProfileDraft((p) => ({ ...p, notes: e.target.value }));
                setVaultSavedMsg('');
              }}
              placeholder="Personal details Jarvis should always remember..."
              className="w-full bg-black/55 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40 leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* Owner Photo Vault Card */}
      <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/10">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Owner Photo Vault
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Say &quot;Meri photo dikhao&quot; or &quot;Show my photos&quot; anytime to open your gallery
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={photoLabelInput}
              onChange={(e) => setPhotoLabelInput(e.target.value)}
              placeholder="Photo label (optional)"
              className="min-h-[44px] bg-black/55 border border-white/15 rounded-xl px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
            />
            <label className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/25 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors">
              <ImagePlus className="w-4 h-4" />
              <span>Add Photo</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
        </div>

        {profileDraft.photos && profileDraft.photos.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {profileDraft.photos.map((ph) => (
              <div
                key={ph.id}
                className="relative group rounded-xl overflow-hidden border border-white/15 bg-black aspect-square"
              >
                <img src={ph.dataUrl} alt={ph.label} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    const next = saveStoredOwnerProfile({
                      ...profileDraft,
                      photos: profileDraft.photos.filter((x) => x.id !== ph.id),
                    });
                    setProfileDraft(next);
                    onUpdateOwnerProfile(next);
                    setVaultSavedMsg('Photo removed.');
                  }}
                  className="absolute top-1.5 right-1.5 min-w-[32px] min-h-[32px] rounded-lg bg-black/80 border border-white/15 text-red-300 hover:text-red-200 flex items-center justify-center cursor-pointer"
                  title="Remove photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-0 inset-x-0 bg-black/80 px-2 py-1 text-[11px] text-slate-200 truncate border-t border-white/10">
                  {ph.label}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 rounded-xl border border-dashed border-white/15 bg-black/30 text-center text-xs text-slate-400">
            No personal photos uploaded yet. Tap &quot;Add Photo&quot; above to store your photos privately.
          </div>
        )}

        {vaultSavedMsg && (
          <div className="text-xs text-emerald-300 font-medium">{vaultSavedMsg}</div>
        )}
      </div>
    </div>
  );
};
