import React from "react";
import { Link } from "wouter";
import {
  Camera,
  ExternalLink,
  FileText,
  Landmark,
  MapPin,
  MessageCircle,
  Shield,
  Video,
  Wrench,
} from "lucide-react";
import { useStore } from "@/contexts/StoreContext";
import { OKOBOJI_VERIFIED_CONTACT } from "../../../shared/catalog";

const VERIFIED_SERVICES = [
  {
    icon: Video,
    title: "Live Video Demo",
    desc: "Schedule a live showroom video call demonstrating cutting, binding, creasing or laminating machines on real stock before ordering.",
  },
  {
    icon: Shield,
    title: "Transit Insurance Options",
    desc: "Equipment transit protection options available during formal quotation and dispatch.",
  },
  {
    icon: Landmark,
    title: "Equipment Finance Assistance",
    desc: "Discuss commercial machinery financing paperwork when requesting your formal quote.",
  },
  {
    icon: Wrench,
    title: "Technical Service & Parts",
    desc: "Dedicated operator guidance, spare blades, dies, and preventative maintenance support from the Okoboji team.",
  },
];

export default function Support() {
  const { openPhotoSearch } = useStore();

  return (
    <div className="studio-shell py-8 lg:py-12 space-y-12">
      <div className="max-w-2xl">
        <div className="flex items-center gap-2.5 mb-2">
          <span className="studio-rule" />
          <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
            Verified Showroom & Specialist Support
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
          Support & live demonstrations
        </h1>
        <p className="text-base text-[#62584E] mt-3 leading-relaxed">
          Connect directly with Okoboji specialists for machine sizing, live demonstrations,
          showroom visits, or spare-part sourcing.
        </p>
      </div>

      {/* Verified Direct Contact Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-[#A34F2A]" />
            <h2 className="font-editorial text-2xl">WhatsApp & Live Demo Desk</h2>
          </div>
          <p className="text-sm text-[#62584E] leading-relaxed">
            Message the verified Okoboji WhatsApp desk directly to schedule a live machine demo or
            confirm machine availability.
          </p>
          <a
            href={`https://wa.me/91${OKOBOJI_VERIFIED_CONTACT.whatsappRaw}?text=${encodeURIComponent(
              "Hello Okoboji team, I would like to schedule a live machine demonstration."
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="studio-btn-primary"
          >
            <span>WhatsApp {OKOBOJI_VERIFIED_CONTACT.whatsappDisplay}</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        <div className="bg-[#FFFCF6] border border-[#D8CABB] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-[#A34F2A]" />
            <h2 className="font-editorial text-2xl">{OKOBOJI_VERIFIED_CONTACT.showroomLabel}</h2>
          </div>
          <p className="text-sm text-[#62584E] leading-relaxed">
            Test paper cutting, creasing, perfect binding, and thermal lamination machines in person
            at the Okoboji showroom.
          </p>
          <a
            href={OKOBOJI_VERIFIED_CONTACT.showroomMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="studio-btn-outline"
          >
            <span>Open Showroom Map</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Verified Service Pillars from CSV Offer Blocks */}
      <section aria-labelledby="services-heading">
        <h2 id="services-heading" className="font-editorial text-3xl mb-6">
          Showroom & buyer services
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {VERIFIED_SERVICES.map(s => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="bg-[#FFFCF6] border border-[#D8CABB] p-5 space-y-3">
                <Icon className="w-5 h-5 text-[#A34F2A]" />
                <h3 className="font-semibold text-base text-[#211E1B]">{s.title}</h3>
                <p className="text-sm text-[#62584E] leading-relaxed">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Self-service Tools */}
      <div className="bg-[#EFE7D8]/70 border border-[#D8CABB] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl text-[#211E1B]">
            Looking for an existing machine model?
          </h2>
          <p className="text-sm text-[#62584E] mt-1">
            Upload a workshop photo to match the model plate or request sourcing from Okoboji.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={openPhotoSearch} className="studio-btn-pill">
            <Camera className="w-4 h-4" />
            <span>Search by photo</span>
          </button>
          <Link href="/quote" className="studio-btn-primary">
            <FileText className="w-4 h-4" />
            <span>Request quote</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
