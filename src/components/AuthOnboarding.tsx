import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  GraduationCap,
  Handshake,
  Landmark,
  Layers,
  Lock,
  Mail,
  MapPin,
  Menu,
  Mic,
  Pause,
  Phone,
  Play,
  ShieldCheck,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { TARGET_PV_ROLES, TRANSPARENCY_DISCLAIMER } from '../data/curriculum';
import { SYNTHETIC_CASES } from '../data/cases';
import type { DegreeType, UserRole } from '../types/pv';
import { ArzonBrandLockup } from './ArzonBrand';
import { AuthAccessModal } from './AuthAccessModal';
import {
  AmbitionBoxBrandIcon,
  GoogleBrandIcon,
  InstagramBrandIcon,
  LinkedInBrandIcon,
} from './BrandIcons';
import { HeroCasePreview } from './HeroCasePreview';
import { PharmaMotionBackdrop } from './PharmaMotionBackdrop';
import {
  Project1LitGraphic,
  Project2OpsGraphic,
  Task12WeekGraphic,
} from './ProgramCardGraphics';
import { ScrollProgressBar, ScrollReveal, ScrollToTopButton } from './ScrollReveal';

import heroEditorialImg from '../assets/images/pv_hero_editorial_1798578816251.jpg';
import mentorAbbasImg from '../assets/images/mentor_abbas_real.webp';

// ALL 18 Official Alumni Company Logos extracted cleanly from PIEP Brochure Page 21
import logoApollo from '../assets/images/logos/apollo.png';
import logoCipla from '../assets/images/logos/cipla.png';
import logoSunPharma from '../assets/images/logos/sun_pharma.png';
import logoIntas from '../assets/images/logos/intas.png';
import logoInfosys from '../assets/images/logos/infosys.png';
import logoSoftgel from '../assets/images/logos/softgel.png';
import logoSerment from '../assets/images/logos/serment.png';
import logoClinData from '../assets/images/logos/clindataceutics.png';
import logoAmd from '../assets/images/logos/amd.png';
import logoPfizer from '../assets/images/logos/pfizer.png';
import logoJnj from '../assets/images/logos/johnson_johnson.png';
import logoHetero from '../assets/images/logos/hetero.png';
import logoAccenture from '../assets/images/logos/accenture.png';
import logoNovartis from '../assets/images/logos/novartis.png';
import logoBayer from '../assets/images/logos/bayer.png';
import logoAstraZeneca from '../assets/images/logos/astrazeneca.png';
import logoAccess from '../assets/images/logos/access_healthcare.png';
import logoEliLilly from '../assets/images/logos/eli_lilly.png';

// Official Government Registrations & Quality Certification Marks (PIEP Brochure p. 23)
import regIsoLogo from '../assets/images/registrations/iso_logo.png';
import regMsmeLogo from '../assets/images/registrations/msme_logo.png';
import regUdyamLogo from '../assets/images/registrations/udyam_logo.png';
import regTaskLogo from '../assets/images/registrations/task_logo.png';
import regTelanganaSeal from '../assets/images/registrations/telangana_seal.png';

const NAV_SECTIONS = [
  { id: 'how-it-works', label: 'How It Works', icon: Layers },
  { id: 'proof', label: 'Campus & Events', icon: Award },
  { id: 'registrations', label: 'Approvals', icon: ShieldCheck },
  { id: 'alumni', label: 'Alumni', icon: Briefcase },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'mentor', label: 'Mentor', icon: UserCheck },
];

// All 18 verbatim companies & logos from Arzon Global PIEP Brochure (page 21)
const ALUMNI_LOGOS = [
  { name: 'Apollo Hospitals', src: logoApollo },
  { name: 'Cipla', src: logoCipla },
  { name: 'Sun Pharma', src: logoSunPharma },
  { name: 'Pfizer', src: logoPfizer },
  { name: 'Johnson & Johnson', src: logoJnj },
  { name: 'Novartis', src: logoNovartis },
  { name: 'AstraZeneca', src: logoAstraZeneca },
  { name: 'Eli Lilly', src: logoEliLilly },
  { name: 'Bayer', src: logoBayer },
  { name: 'INTAS', src: logoIntas },
  { name: 'Infosys', src: logoInfosys },
  { name: 'Accenture', src: logoAccenture },
  { name: 'Hetero', src: logoHetero },
  { name: 'Softgel Healthcare', src: logoSoftgel },
  { name: 'ClinDataCeutics', src: logoClinData },
  { name: 'Access Healthcare', src: logoAccess },
  { name: 'Serment Lifesciences', src: logoSerment },
  { name: 'AMD', src: logoAmd },
];

// Official Google Business Profile share link provided by Arzon Global
const GOOGLE_REVIEWS_URL = 'https://share.google/a55BS8EY4phth4wR1';

// Verified Google Maps reviews (starts with the 4 verbatim quotes from Arzon Global PIEP Brochure p. 18).
// Add additional pasted real reviews to this list anytime — the carousel scales automatically.
interface GoogleReviewItem {
  name: string;
  initial: string;
  avatarBg: string;
  meta: string;
  quote: string;
  rating?: number;
  avatarUrl?: string;
}

const GOOGLE_REVIEWS: GoogleReviewItem[] = [
  {
    name: 'Pradeep Kumar Korra',
    initial: 'P',
    avatarBg: '#4285F4',
    meta: 'Local Guide · Google Review',
    quote: 'The mentors are genuinely knowledgeable in their field.',
    rating: 5,
  },
  {
    name: 'Guntupalli Manasa',
    initial: 'G',
    avatarBg: '#0F9D58',
    meta: 'Student · Google Review',
    quote: 'Arzon Global helped me understand industry requirements and improve my knowledge.',
    rating: 5,
  },
  {
    name: 'Shahid Shaikh',
    initial: 'S',
    avatarBg: '#DB4437',
    meta: 'Student · Google Review',
    quote: 'Valuable insights into Regulatory Affairs, the field I aspire to pursue.',
    rating: 5,
  },
  {
    name: 'Siri Chandana Thouti',
    initial: 'S',
    avatarBg: '#7E57C2',
    meta: 'Student · Google Review',
    quote: 'Very clear, informative, and engaging throughout.',
    rating: 5,
  },
];

interface RecognitionPhoto {
  src: string;
  tag: string;
  title: string;
  detail: string;
  icon: typeof Award;
  accent: string;
  objectPosition: string;
}

const RECOGNITION_PHOTOS: RecognitionPhoto[] = [
  {
    src: '/assets/aistudio/WhatsApp_Image_2026-12-30_at_12.24.00_PM__1__79c06439.jpeg',
    tag: 'Award',
    title: 'Global Impact Award · ICAATAS 2026',
    detail: 'Recognised for bridging pharmacy academics with practical training.',
    icon: Award,
    accent: '#38BDF8',
    objectPosition: 'object-[50%_56%]',
  },
  {
    src: '/assets/aistudio/IMG_3031_5859aa75.JPG',
    tag: 'State Initiative',
    title: 'TASK Leadership Meet · Telangana',
    detail: 'Collaborative session supporting student skill readiness.',
    icon: Landmark,
    accent: '#34D399',
    objectPosition: 'object-[50%_44%]',
  },
  {
    src: '/assets/aistudio/WhatsApp_Image_2026-12-30_at_12.39.47_PM__1__f2174abb.jpeg',
    tag: 'Campus Meet',
    title: 'Malla Reddy University',
    detail: 'Leadership & faculty interaction advancing pharma education.',
    icon: Building2,
    accent: '#38BDF8',
    objectPosition: 'object-[50%_38%]',
  },
  {
    src: '/assets/aistudio/WhatsApp_Image_2026-12-30_at_12.24.00_PM_207bd61e.jpeg',
    tag: 'Academic MoU',
    title: 'MoU Signing · Woxsen University',
    detail: 'Collaboration for student skill programmes and exposure.',
    icon: Handshake,
    accent: '#34D399',
    objectPosition: 'object-[50%_28%]',
  },
  {
    src: '/assets/aistudio/IMG_7910_ee6bd355.jpg',
    tag: 'Global Event',
    title: 'PHUSE APAC Connect',
    detail: 'Represented on stage discussing clinical & pharma pathways.',
    icon: Mic,
    accent: '#38BDF8',
    objectPosition: 'object-[50%_50%]',
  },
];

const GOVT_REGISTRATIONS = [
  {
    name: 'ISO 9001:2015',
    status: 'Certified',
    statusColor: '#38BDF8',
    logo: regIsoLogo,
    logoClass: 'max-h-[68px] max-w-[110px]',
    desc: 'Certified to the international standard for quality management.',
  },
  {
    name: 'MSME, Govt. of India',
    status: 'Registered',
    statusColor: '#FBBF24',
    logo: regMsmeLogo,
    logoClass: 'max-h-[70px] max-w-[100px]',
    desc: 'Registered under Micro, Small & Medium Enterprises, Government of India.',
  },
  {
    name: 'Udyam Registration',
    status: 'Registered',
    statusColor: '#FBBF24',
    logo: regUdyamLogo,
    logoClass: 'max-h-[54px] max-w-full',
    desc: "Listed on the Ministry of MSME's official Udyam portal.",
  },
  {
    name: 'TASK, Govt. of Telangana',
    status: 'Supported',
    statusColor: '#34D399',
    logo: regTaskLogo,
    logoClass: 'max-h-[70px] max-w-[100px]',
    desc: 'Backed by the Telangana Academy for Skill and Knowledge.',
  },
];

const IMPACT_SNAPSHOT = [
  {
    value: '100,000+',
    label: 'Students guided',
    note: 'Across pharmacy & life sciences',
    accent: '#38BDF8',
    icon: GraduationCap,
  },
  {
    value: "1,000's",
    label: 'Internships secured',
    note: 'Supervised & simulation-backed',
    accent: '#34D399',
    icon: Briefcase,
  },
  {
    value: '150+',
    label: 'Community events',
    note: 'Campus meets, talks & MoUs',
    accent: '#FBBF24',
    icon: Award,
  },
  {
    value: '9.3/10',
    label: 'Student rating',
    note: 'From Arzon Global internal records',
    accent: '#38BDF8',
    icon: Star,
  },
];

const GRADUATION_YEARS = Array.from({ length: 12 }, (_, idx) => String(2029 - idx));

export function AuthOnboarding() {
  const {
    firebaseUser,
    profile,
    selectedPortal,
    setSelectedPortal,
    hasExistingDoc,
    lockedCategory,
    isSuperAdmin,
    signingIn,
    authError,
    clearAuthError,
    completeOnboarding,
    signOut,
  } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || firebaseUser?.displayName || '');
  const [mobileNumber, setMobileNumber] = useState(profile?.mobileNumber || '');
  const [degree, setDegree] = useState<DegreeType>(profile?.degree || 'B.Pharm');
  const [collegeName, setCollegeName] = useState(profile?.collegeName || '');
  const [graduationYear, setGraduationYear] = useState(profile?.graduationYear || '');
  const [city, setCity] = useState(profile?.city || '');
  const [cohort, setCohort] = useState(profile?.cohort || 'Hyderabad Cohort 2026');
  const [targetRole, setTargetRole] = useState(profile?.targetRole || TARGET_PV_ROLES[0].title);
  const [departmentTitle, setDepartmentTitle] = useState('PV Trainer / Mentor');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [activeSection, setActiveSection] = useState('');
  const [authModalPortal, setAuthModalPortal] = useState<UserRole | null>(null);
  const [reviewsPaused, setReviewsPaused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (firebaseUser && profile && !profile.onboardingComplete) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-20% 0px -60% 0px', threshold: 0 }
    );
    for (const s of NAV_SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    const onScroll = () => {
      if (window.scrollY < 240) setActiveSection('');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [firebaseUser, profile]);

  // Step 2: Role-Aware Profile Submission (Student OR Admin — both require approval)
  if (firebaseUser && profile && !profile.onboardingComplete) {
    const isCategoryLocked = hasExistingDoc && !isSuperAdmin && Boolean(lockedCategory);
    const effectivePortal = isCategoryLocked && lockedCategory ? lockedCategory : selectedPortal;
    const isAdminReq = effectivePortal === 'admin';
    const handleFinish = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!fullName.trim()) {
        setFormError('Please enter your full name.');
        return;
      }
      const digitsOnly = mobileNumber.replace(/\D/g, '');
      if (!isAdminReq && (digitsOnly.length < 10 || digitsOnly.length > 15)) {
        setFormError('Please enter a valid mobile number (10 to 15 digits, e.g., +91 98765 43210).');
        return;
      }
      if (isAdminReq && mobileNumber.trim() && (digitsOnly.length < 10 || digitsOnly.length > 15)) {
        setFormError('Please enter a valid mobile number (10 to 15 digits) or leave it blank.');
        return;
      }
      setSubmitting(true);
      setFormError('');
      try {
        await completeOnboarding({
          fullName,
          mobileNumber: mobileNumber.trim() || undefined,
          degree,
          collegeName: !isAdminReq ? collegeName.trim() || undefined : undefined,
          graduationYear: !isAdminReq ? graduationYear.trim() || undefined : undefined,
          city: city.trim() || undefined,
          cohort,
          targetRole,
          departmentTitle: isAdminReq ? departmentTitle : undefined,
          requestedRole: effectivePortal,
        });
      } catch {
        setFormError('Unable to save your profile. Please try again.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#0F1114] text-[#F3F6FA] flex flex-col justify-center py-12 px-6 relative overflow-hidden">
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 0%, rgba(56,189,248,0.12), transparent 52%)',
          }}
        />
        <div className="relative view-enter max-w-xl w-full mx-auto bg-[#16191F] border border-[#2A303B] rounded-2xl p-8 md:p-10">
          <div className="flex items-center justify-between mb-8">
            <ArzonBrandLockup theme="dark" fullWallpaper compact />
            <button
              type="button"
              onClick={signOut}
              className="btn-tactile text-xs font-medium text-[#A3ADBC] hover:text-[#F3F6FA] cursor-pointer"
            >
              Use another account
            </button>
          </div>

          {isCategoryLocked ? (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0F1114] border border-[#38BDF8]/30 text-xs text-[#CBD5E1] mb-6">
              <Lock className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span>
                Locked to <strong className="text-[#F3F6FA]">{isAdminReq ? 'Admin (incl. Trainer)' : 'Student'}</strong> category. Only the Super Admin can change an account&apos;s category.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#0F1114] border border-[#2A303B] rounded-xl mb-6">
              <button
                type="button"
                onClick={() => setSelectedPortal('student')}
                className={`btn-tactile py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  !isAdminReq ? 'bg-[#38BDF8] text-[#08111A]' : 'text-[#A3ADBC] hover:text-[#F3F6FA]'
                }`}
              >
                1. Student
              </button>
              <button
                type="button"
                onClick={() => setSelectedPortal('admin')}
                className={`btn-tactile py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                  isAdminReq ? 'bg-[#38BDF8] text-[#08111A]' : 'text-[#A3ADBC] hover:text-[#F3F6FA]'
                }`}
              >
                2. Admin (incl. Trainer)
              </button>
            </div>
          )}

          <h1 className="text-2xl text-[#F3F6FA] font-semibold tracking-tight mb-2">
            {isAdminReq ? 'Request Admin / Trainer Access' : 'Complete your Student profile'}
          </h1>
          <p className="text-sm text-[#A3ADBC] mb-7 leading-relaxed">
            {isAdminReq
              ? 'Your Admin profile request (includes Trainer & Mentor tools) will be saved for Super Admin approval. Once submitted, this Google account is locked to the Admin category.'
              : 'Your Student profile will be reviewed by an Admin before unlocking your 12-Week Task cases. Once submitted, this Google account is locked to the Student category.'}
          </p>

          <form onSubmit={handleFinish} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={isAdminReq ? 'e.g., Mr. Abbas' : 'e.g., Ananya Sharma'}
                className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  Verified Google Email
                </label>
                <div className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0B0D10] text-[#CBD5E1] flex items-center justify-between gap-2">
                  <span className="truncate">{firebaseUser.email || profile.email}</span>
                  <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" aria-label="Verified by Google" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  Mobile Number {!isAdminReq && <span className="text-[#FB7185]">*</span>}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#7A8597] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none tabular-nums"
                    required={!isAdminReq}
                  />
                </div>
              </div>
            </div>

            {isAdminReq ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Role Title / Department</label>
                  <input
                    type="text"
                    value={departmentTitle}
                    onChange={(e) => setDepartmentTitle(e.target.value)}
                    placeholder="e.g., Pharmacovigilance Trainer"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">City (optional)</label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#7A8597] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Hyderabad"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Qualification</label>
                    <select
                      value={degree}
                      onChange={(e) => setDegree(e.target.value as DegreeType)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] focus:border-[#38BDF8] focus:outline-none"
                    >
                      <option value="B.Pharm">B.Pharm</option>
                      <option value="M.Pharm">M.Pharm</option>
                      <option value="Pharm.D">Pharm.D</option>
                      <option value="Life Sciences">Life Sciences</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Graduation Year (optional)</label>
                    <select
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] focus:border-[#38BDF8] focus:outline-none"
                    >
                      <option value="">Select year</option>
                      {GRADUATION_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">College / University (optional)</label>
                    <input
                      type="text"
                      value={collegeName}
                      onChange={(e) => setCollegeName(e.target.value)}
                      placeholder="e.g., Osmania University"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">City / Location (optional)</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#7A8597] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g., Hyderabad"
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Batch / Cohort</label>
                    <input
                      type="text"
                      value={cohort}
                      onChange={(e) => setCohort(e.target.value)}
                      placeholder="Hyderabad Cohort 2026"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">Target Entry-Level PV Role</label>
                    <select
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] focus:border-[#38BDF8] focus:outline-none"
                    >
                      {TARGET_PV_ROLES.map((r) => (
                        <option key={r.id} value={r.title}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            {formError && (
              <p className="text-xs font-medium text-[#FB7185] bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-3.5 py-2.5">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Submitting profile...'
                : isAdminReq
                ? 'Submit Admin Request for Approval'
                : 'Submit Student Profile for Approval'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Step 1: Proof-Backed Visual Landing with Living DNA & Molecular Motion UI/UX
  return (
    <div className="min-h-screen bg-[#0F1114] text-[#F3F6FA] flex flex-col relative overflow-x-clip">
      {/* Living Background: Drifting Molecular Constellation + Scroll-Linked DNA Double-Helix */}
      <PharmaMotionBackdrop />
      <ScrollProgressBar />

      {/* Clean 3-Zone Sticky Header */}
      <header className="sticky top-0 z-40 bg-[#0F1114]/92 backdrop-blur-md border-b border-white/[0.08]">
        <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="btn-tactile shrink-0">
            <ArzonBrandLockup theme="dark" fullWallpaper compact />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm">
            {NAV_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`relative py-1 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    isActive ? 'text-[#F3F6FA] font-semibold' : 'text-[#A3ADBC] hover:text-[#F3F6FA]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      isActive ? 'text-[#38BDF8]' : 'text-[#64748B]'
                    }`}
                  />
                  {sec.label}
                  <span
                    className={`absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#38BDF8] origin-left transition-transform duration-200 ${
                      isActive ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalPortal('student')}
              disabled={signingIn}
              className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              Student
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAuthModalPortal('admin')}
              disabled={signingIn}
              className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F3F6FA] bg-[#16191F] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden p-2 rounded-lg bg-[#16191F] border border-[#2A303B] text-[#CBD5E1] hover:text-[#F3F6FA] hover:border-[#38BDF8]/50 cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile section navigation"
            className="lg:hidden border-t border-white/[0.08] bg-[#0F1114]/98 px-6 py-3 grid grid-cols-2 gap-2"
          >
            {NAV_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] bg-[#16191F] border border-[#2A303B] hover:border-[#38BDF8]/40 hover:text-[#F3F6FA]"
                >
                  <Icon className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  <span className="truncate">{sec.label}</span>
                </a>
              );
            })}
          </nav>
        )}
      </header>

      {authError && (
        <div
          role="alert"
          className="sticky top-16 z-30 bg-[#1B1014]/95 backdrop-blur-md border-b border-[#FB7185]/40"
        >
          <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-3 flex items-start justify-between gap-4 text-xs text-[#FECDD3]">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#FB7185] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{authError}</p>
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-[#FDA4AF] hover:text-white p-0.5 shrink-0 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main id="top" className="flex-1 relative z-10">
        {/* Hero Split — Outcome Headline + Authentic Editorial Pharma Photograph */}
        <section className="relative border-b border-white/[0.07]">
          <div className="relative w-full max-w-[1280px] mx-auto px-6 lg:px-10 pt-12 lg:pt-16 pb-14 lg:pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#38BDF8] mb-4">
                  Arzon Global <span aria-hidden="true" className="text-[#7A8597] mx-1.5">·</span>
                  <span className="text-[#CBD5E1]">PIEP — Pharma Industry Experience Programme</span>
                </p>

                <h1 className="text-4xl sm:text-5xl lg:text-[3.3rem] leading-[1.08] font-bold text-[#F3F6FA] tracking-[-0.03em] mb-5 [text-wrap:balance]">
                  Don&apos;t just study pharma.{' '}
                  <span className="bg-gradient-to-r from-[#E0F2FE] via-[#38BDF8] to-[#34D399] bg-clip-text text-transparent">
                    Experience the industry
                  </span>{' '}
                  before your first job.
                </h1>

                <p className="text-[15px] sm:text-base text-[#CBD5E1] leading-relaxed max-w-xl mb-6">
                  A practical, mentor-aligned pharmacovigilance training workbench built for B.Pharm, M.Pharm, Pharm.D, and Life Sciences graduates. Move beyond theory with a <strong className="font-semibold text-[#F3F6FA]">12-Week Task ({SYNTHETIC_CASES.length} synthetic safety cases)</strong>, <strong className="font-semibold text-[#F3F6FA]">Project 1 (12 medical journal screenings)</strong>, <strong className="font-semibold text-[#F3F6FA]">Project 2 (SLA, QC &amp; CAPA operations)</strong>, a 360-question timed exam, and mentor viva review — all using 100% simulated training data.
                </p>

                {/* Before -> After Outcome Strip with Visual Arrow Path */}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-stretch gap-2.5 sm:gap-3 mb-7 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#16191F]/85 backdrop-blur-sm border border-white/[0.1] flex flex-col justify-center">
                    <p className="font-semibold text-[#94A3B8] mb-1">Where most start</p>
                    <p className="text-[#CBD5E1]">No real tools · No documented work · Theory only</p>
                  </div>

                  {/* Visual Transformation Arrow */}
                  <div className="flex items-center justify-center" aria-hidden="true">
                    <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#38BDF8]/25 to-[#34D399]/25 border border-[#34D399]/50 text-[#34D399] flex items-center justify-center">
                      <ArrowRight className="w-4 h-4 hidden sm:block" />
                      <ArrowDown className="w-4 h-4 sm:hidden" />
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#10B981]/12 backdrop-blur-sm border border-[#34D399]/45 flex flex-col justify-center">
                    <p className="font-semibold text-[#34D399] mb-1">Where Arzon takes you</p>
                    <p className="text-[#F3F6FA]">12-Week Task · 2 portfolio projects · Job-ready</p>
                  </div>
                </div>

                <p className="text-xs text-[#94A3B8]">
                  B.Pharm · M.Pharm · Pharm.D · ISO 9001:2015 · MSME · TASK Supported
                </p>
              </div>

              {/* Hero Visual: Authentic Documentary Editorial Pharma Photo */}
              <div className="lg:col-span-6 flex items-stretch">
                <div className="relative w-full min-h-[340px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-[#2A303B] bg-[#16191F] flex flex-col justify-end shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]">
                  <img
                    src={heroEditorialImg}
                    alt="Pharmacy graduate working at a modern drug safety desk reviewing clinical safety case folders"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/90 via-[#0B0D10]/25 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="relative p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#34D399] mb-1">
                        Practical Training Environment
                      </p>
                      <p className="text-base font-semibold text-[#F3F6FA] leading-snug max-w-sm">
                        Real-style safety case desks built for fresh pharmacy graduates.
                      </p>
                    </div>
                    <a
                      href="#live-walkthrough"
                      className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F1114]/90 border border-white/15 text-xs font-semibold text-[#F3F6FA] hover:border-[#38BDF8]/60 whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      See 4-step walkthrough
                      <ArrowDown className="w-3.5 h-3.5 text-[#38BDF8]" />
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Unboxed Floating 3D Perspective Proof Strip (No enclosing boxes!) */}
            <div className="relative mt-14 pt-10 pb-4 [perspective:1200px]">
              {/* Subtle horizon light line separating hero from floating 3D stats */}
              <div
                className="pointer-events-none absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/18 to-transparent"
                aria-hidden="true"
              />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-10 gap-x-6 items-center">
                {[
                  {
                    value: '100,000+',
                    label: 'Students guided',
                    sub: 'B.Pharm · M.Pharm · Pharm.D',
                    glow: 'rgba(56,189,248,0.38)',
                    medallionBg: 'linear-gradient(145deg, #1E3A4C 0%, #0E1B26 100%)',
                    icon: <GraduationCap className="w-6 h-6 text-[#7DD3FC]" />,
                    star: false,
                  },
                  {
                    value: '4.5',
                    label: 'Google Reviews',
                    sub: '459 verified ratings',
                    glow: 'rgba(66,133,244,0.32)',
                    medallionBg: 'linear-gradient(145deg, #FFFFFF 0%, #E2E8F0 100%)',
                    icon: <GoogleBrandIcon className="w-6 h-6" />,
                    star: true,
                  },
                  {
                    value: '4.8',
                    label: 'AmbitionBox',
                    sub: 'Culture & mentoring score',
                    glow: 'rgba(86,112,251,0.38)',
                    medallionBg: 'linear-gradient(145deg, #27316B 0%, #141936 100%)',
                    icon: <AmbitionBoxBrandIcon className="w-7 h-7" />,
                    star: true,
                  },
                  {
                    value: '48K',
                    label: 'Instagram',
                    sub: '@arzon.global community',
                    glow: 'rgba(214,41,118,0.34)',
                    medallionBg: 'linear-gradient(145deg, #3A1F33 0%, #1C111B 100%)',
                    icon: <InstagramBrandIcon className="w-7 h-7" />,
                    star: false,
                  },
                ].map((stat, idx) => (
                  <div
                    key={stat.label}
                    className="group relative flex flex-col items-center text-center px-3 transition-transform duration-300 ease-out hover:-translate-y-2"
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    {/* Fading vertical hairline divider between items on desktop */}
                    {idx > 0 && (
                      <span
                        className="hidden lg:block pointer-events-none absolute -left-3 top-2 bottom-2 w-px bg-gradient-to-b from-transparent via-white/14 to-transparent"
                        aria-hidden="true"
                      />
                    )}

                    {/* Floating 3D angled icon medallion with floor shadow */}
                    <div className="relative mb-4">
                      <div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-300 ease-out group-hover:[transform:rotateY(-14deg)_rotateX(10deg)_scale(1.06)]"
                        style={{
                          background: stat.medallionBg,
                          transform: 'rotateX(14deg) rotateY(-10deg)',
                          boxShadow: `0 18px 34px -10px ${stat.glow}, inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -4px 10px rgba(0,0,0,0.4)`,
                        }}
                      >
                        {stat.icon}
                      </div>
                      <span
                        className="pointer-events-none block mx-auto mt-2.5 h-1.5 w-10 rounded-full blur-[5px] opacity-65 transition-all duration-300 group-hover:w-12 group-hover:opacity-90"
                        style={{ background: stat.glow }}
                        aria-hidden="true"
                      />
                    </div>

                    {/* Floating numeral + label directly on open canvas */}
                    <p
                      className="text-3xl sm:text-[2.15rem] font-extrabold text-[#F3F6FA] tabular-nums leading-none inline-flex items-center gap-1.5"
                      style={{ textShadow: '0 8px 24px rgba(0,0,0,0.55)' }}
                    >
                      {stat.value}
                      {stat.star && <Star className="w-5 h-5 fill-[#FBBF24] text-[#FBBF24]" />}
                    </p>
                    <p className="text-sm font-semibold text-[#E2E8F0] mt-2">{stat.label}</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">{stat.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1: How It Works — Independent Spacious Section with Editorial Photography */}
        <section id="how-it-works" className="scroll-mt-24 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-20 lg:py-24">
          <ScrollReveal variant="up">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-sm font-medium text-[#38BDF8] mb-2">Inside Your Workbench</p>
                <h2 className="text-3xl lg:text-4xl font-bold text-[#F3F6FA]">
                  Learn it. Do it. <span className="text-[#34D399]">Prove it.</span>
                </h2>
              </div>
              <p className="text-sm text-[#A3ADBC] max-w-md leading-relaxed">
                Every stage unlocks in sequence once you pass the previous one — checklists, templates, and mentor review open automatically inside your student account.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
              {[
                {
                  step: '12-Week Task · Learn It',
                  title: `${SYNTHETIC_CASES.length} Safety Cases (ICSR)`,
                  line: 'Check seriousness, code drug & event terms, build narratives, and pass 2 of 3 cases each week to unlock the next week.',
                  meta: '35% Weight · Opens on Day 1',
                  graphic: <Task12WeekGraphic />,
                },
                {
                  step: 'Project 01 · Do It',
                  title: '12 Short Medical Articles',
                  line: 'Unlocks after Week 6. Scan real-style journal summaries to spot hidden side effects and decide include, exclude, or escalate.',
                  meta: '15% Weight · Unlocks after Wk 6',
                  graphic: <Project1LitGraphic />,
                },
                {
                  step: 'Project 02 · Prove It',
                  title: 'Quality Desk & Timed Exam',
                  line: 'Unlocks after 12/12 articles. Track SLA deadlines, QC findings, CAPA plans, and complete your final viva & timed exam.',
                  meta: '20% Weight · Unlocks after P1',
                  graphic: <Project2OpsGraphic />,
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="card-interactive group bg-[#16191F]/92 backdrop-blur-sm border border-[#2A303B] rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {card.graphic}
                    <div className="p-6">
                      <p className="text-xs font-medium text-[#38BDF8] mb-2">{card.step}</p>
                      <h3 className="text-lg font-bold text-[#F3F6FA] mb-2">{card.title}</h3>
                      <p className="text-sm text-[#A3ADBC] leading-relaxed">{card.line}</p>
                    </div>
                  </div>
                  <div className="px-6 py-3.5 border-t border-white/[0.07] text-xs font-medium text-[#94A3B8]">
                    {card.meta}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-white/[0.08] text-xs">
              <div className="p-4 rounded-xl bg-[#16191F]/80 border border-white/[0.07]">
                <p className="font-semibold text-[#F3F6FA] mb-1">Guided Week-by-Week Progress</p>
                <p className="text-[#A3ADBC] leading-relaxed">
                  Your active week highlights clearly in green inside the ICSR Workbench so you always know exactly where to continue.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#16191F]/80 border border-white/[0.07]">
                <p className="font-semibold text-[#F3F6FA] mb-1">Instant Auto-Grading &amp; Draft Saves</p>
                <p className="text-[#A3ADBC] leading-relaxed">
                  Every case draft and literature decision saves securely to your student account with accuracy checks before moving forward.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#16191F]/80 border border-white/[0.07]">
                <p className="font-semibold text-[#F3F6FA] mb-1">Admin &amp; Mentor Oversight</p>
                <p className="text-[#A3ADBC] leading-relaxed">
                  Approved mentors review cohort progress, send gentle reminders, and verify readiness for placement interviews.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* SECTION 2: Awards, Campuses & Global Events — Compact Landscape 3x2 Gallery */}
        <section id="proof" className="scroll-mt-24 bg-[#12151A]/65 backdrop-blur-[2px] border-y border-white/[0.08]">
          <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-14 lg:py-16">
            <ScrollReveal variant="up">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-7">
                <div>
                  <p className="text-sm font-medium text-[#38BDF8] mb-1.5">Awards, Campuses &amp; Global Events</p>
                  <h2 className="text-2xl lg:text-3xl font-bold text-[#F3F6FA]">
                    On stage, on campus, and in the room.
                  </h2>
                </div>
                <a
                  href="#registrations"
                  className="text-xs font-medium text-[#34D399] hover:text-[#6EE7B7] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  View Government Approvals &amp; Logos →
                </a>
              </div>

              {/* Compact Uniform Landscape Grid — 5 Real Photos (3 on top + 2 centered on bottom) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                {RECOGNITION_PHOTOS.map((item, idx) => {
                  const Icon = item.icon;
                  const placementClass =
                    idx === 3
                      ? 'lg:col-span-2 lg:col-start-2'
                      : idx === 4
                      ? 'lg:col-span-2 lg:col-start-4 sm:col-span-2 sm:max-w-[calc(50%-0.5rem)] sm:mx-auto lg:max-w-none lg:mx-0'
                      : 'lg:col-span-2';
                  return (
                    <article
                      key={item.title}
                      className={`rounded-xl border border-[#2A303B] bg-[#16191F]/90 backdrop-blur-md overflow-hidden flex flex-col w-full ${placementClass}`}
                    >
                      <div className="aspect-[16/9] w-full bg-[#0B0D10] overflow-hidden border-b border-white/[0.08]">
                        <img
                          src={item.src}
                          alt={item.title}
                          loading="lazy"
                          className={`w-full h-full object-cover ${item.objectPosition}`}
                        />
                      </div>
                      <div className="px-4 py-3.5 space-y-1 flex-1">
                        <p className="text-[11px] font-medium inline-flex items-center gap-1.5" style={{ color: item.accent }}>
                          <Icon className="w-3 h-3 shrink-0" />
                          {item.tag}
                        </p>
                        <h3 className="text-sm font-bold text-[#F3F6FA] leading-snug">{item.title}</h3>
                        <p className="text-xs text-[#A3ADBC] leading-relaxed line-clamp-2">{item.detail}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* SECTION 2B: Dedicated Government Registrations & Quality Certifications */}
        <section id="registrations" className="scroll-mt-24 border-b border-white/[0.08] bg-[#0D1015]/80">
          <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-14 lg:py-16">
            <ScrollReveal variant="up">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-sm font-medium text-[#34D399] mb-1.5">Government Approvals &amp; Certifications</p>
                  <h2 className="text-2xl lg:text-3xl font-bold text-[#F3F6FA]">
                    Registered. Certified. Government-supported.
                  </h2>
                </div>
                <p className="text-xs text-[#94A3B8] max-w-md md:text-right leading-relaxed">
                  Registered with the Government of India, certified for quality management, and supported by the Government of Telangana.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {GOVT_REGISTRATIONS.map((reg) => (
                  <article
                    key={reg.name}
                    className="rounded-xl border border-[#2A303B] bg-[#16191F]/90 p-4 flex flex-col gap-3.5 transition-all duration-200 hover:-translate-y-1 hover:border-[#34D399]/45"
                  >
                    <div className="h-[88px] w-full rounded-lg bg-white px-4 py-2.5 flex items-center justify-center border border-white/20 shadow-sm">
                      <img
                        src={reg.logo}
                        alt={reg.name}
                        loading="lazy"
                        className={`w-auto h-auto object-contain ${reg.logoClass}`}
                      />
                    </div>
                    <div className="space-y-1 flex-1">
                      <p
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: reg.statusColor }}
                      >
                        {reg.status}
                      </p>
                      <h3 className="text-sm font-bold text-[#F3F6FA]">{reg.name}</h3>
                      <p className="text-xs text-[#A3ADBC] leading-relaxed">{reg.desc}</p>
                    </div>
                  </article>
                ))}
              </div>

              {/* Official Certificate Marks Strip (Govt. of Telangana Seal + ISO + MSME) */}
              <div className="mt-5 rounded-xl border border-[#34D399]/25 bg-gradient-to-r from-[#111922] via-[#131C24] to-[#101D1A] px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-white p-1 flex items-center justify-center shrink-0 border border-[#34D399]/40">
                    <img
                      src={regTelanganaSeal}
                      alt="Government of Telangana Official Seal"
                      loading="lazy"
                      className="w-full h-full object-contain rounded-full"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#34D399]">On Every Arzon Certificate</p>
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">
                      The ISO 9001:2015, MSME, and Government of Telangana marks appear on every certificate alongside a QR code recruiters can verify.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="h-10 px-3 rounded-lg bg-white flex items-center justify-center border border-white/20">
                    <img src={regIsoLogo} alt="ISO 9001:2015" loading="lazy" className="h-7 w-auto object-contain" />
                  </div>
                  <div className="h-10 px-3 rounded-lg bg-white flex items-center justify-center border border-white/20">
                    <img src={regMsmeLogo} alt="MSME" loading="lazy" className="h-7 w-auto object-contain" />
                  </div>
                  <div className="h-10 w-10 p-1 rounded-lg bg-white flex items-center justify-center border border-white/20">
                    <img src={regTelanganaSeal} alt="Government of Telangana" loading="lazy" className="h-full w-auto object-contain" />
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* SECTION 2C: Reach & Impact — Dedicated Pre-Signup Category */}
        <section id="reach" className="scroll-mt-24 border-b border-white/[0.08] bg-[#12151A]/65 backdrop-blur-[2px]">
          <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-14 lg:py-16">
            <ScrollReveal variant="up">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-7">
                <div>
                  <p className="text-sm font-medium text-[#38BDF8] mb-1.5">Reach &amp; Impact</p>
                  <h2 className="text-2xl lg:text-3xl font-bold text-[#F3F6FA]">
                    Numbers you can check before you sign up.
                  </h2>
                </div>
                <p className="text-xs text-[#94A3B8] whitespace-nowrap">
                  Source: Arzon Global internal records · PIEP Brochure
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {IMPACT_SNAPSHOT.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-[#2A303B] bg-[#16191F]/90 p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-1 hover:border-[#38BDF8]/45"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="w-9 h-9 rounded-lg flex items-center justify-center border border-white/10"
                          style={{ backgroundColor: `${stat.accent}1A` }}
                        >
                          <Icon className="w-4 h-4" style={{ color: stat.accent }} />
                        </span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]/75" />
                      </div>
                      <div>
                        <p className="text-2xl sm:text-3xl font-extrabold text-[#F3F6FA] tabular-nums leading-none">
                          {stat.value}
                        </p>
                        <p className="text-sm font-semibold text-[#E2E8F0] mt-2">{stat.label}</p>
                        <p className="text-xs text-[#94A3B8] mt-0.5 leading-snug">{stat.note}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* SECTION 3: Alumni — Independent Full Section with 18-Logo Marquee & Role Outcomes */}
        <section id="alumni" className="scroll-mt-24 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-20 lg:py-24">
          <ScrollReveal variant="up">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-sm font-medium text-[#38BDF8] mb-2">Where Arzon Alumni Work</p>
                <h2 className="text-3xl lg:text-4xl font-bold text-[#F3F6FA]">
                  Hiring across 100+ pharma, clinical research &amp; healthcare teams.
                </h2>
              </div>
              <p className="text-xs text-[#94A3B8] whitespace-nowrap">Hover logos to pause</p>
            </div>

            <div className="marquee-container marquee-mask overflow-hidden py-3 mb-12">
              <div className="marquee-track gap-4">
                {[...ALUMNI_LOGOS, ...ALUMNI_LOGOS].map((logo, idx) => (
                  <div
                    key={`${logo.name}-${idx}`}
                    title={logo.name}
                    className="w-[156px] sm:w-[172px] h-[78px] shrink-0 rounded-xl bg-white border border-white/25 px-3 py-2 flex items-center justify-center shadow-sm transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <img
                      src={logo.src}
                      alt={logo.name}
                      referrerPolicy="no-referrer"
                      className="max-h-[50px] max-w-[138px] w-auto h-auto object-contain"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Alumni Career Pathways Grid so Alumni Anchor feels complete & grounded */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  role: 'Drug Safety Associate',
                  focus: 'ICSR Case Processing',
                  desc: 'End-to-end safety intake, duplicate checking, MedDRA/WHO Drug concept coding, seriousness review, and clinical narrative drafting.',
                },
                {
                  role: 'Literature Surveillance Analyst',
                  focus: 'Medical Journal Screening',
                  desc: 'Daily screening of peer-reviewed journals for suspected adverse drug reactions, valid case extraction, and escalation logging.',
                },
                {
                  role: 'PV Quality & Compliance Trainee',
                  focus: 'SLA, QC & CAPA Operations',
                  desc: 'Managing regulatory reporting deadlines, source-to-database checks, Attempt 1–3 follow-ups, and Corrective & Preventive Action documentation.',
                },
              ].map((pathway) => (
                <div
                  key={pathway.role}
                  className="p-6 rounded-2xl bg-[#16191F]/88 border border-[#2A303B] space-y-2"
                >
                  <p className="text-xs font-medium text-[#34D399]">{pathway.focus}</p>
                  <h3 className="text-lg font-bold text-[#F3F6FA]">{pathway.role}</h3>
                  <p className="text-sm text-[#A3ADBC] leading-relaxed">{pathway.desc}</p>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </section>

        {/* SECTION 4: Verified Google Reviews — Independent Spacious Section */}
        <section id="reviews" className="scroll-mt-24 bg-[#12151A]/65 backdrop-blur-[2px] border-y border-white/[0.08]">
          <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-20 lg:py-24">
            <ScrollReveal variant="up">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                  <p className="text-sm font-medium text-[#38BDF8] mb-2 inline-flex items-center gap-2">
                    <GoogleBrandIcon className="w-4 h-4" />
                    Verified Google Reviews
                  </p>
                  <h2 className="text-3xl lg:text-4xl font-bold text-[#F3F6FA]">
                    459 students reviewed us on Google.
                  </h2>
                </div>
                <div className="flex flex-col sm:items-end gap-2">
                  <p className="text-sm text-[#34D399] font-medium flex items-center gap-1.5">
                    <Star className="w-4 h-4 fill-[#FBBF24] text-[#FBBF24]" />
                    93% rate Arzon Global 4 or 5 stars
                  </p>
                  <a
                    href={GOOGLE_REVIEWS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3F6FA] hover:text-[#38BDF8]"
                  >
                    <GoogleBrandIcon className="w-3.5 h-3.5" />
                    Read all 459 reviews on Google
                    <ExternalLink className="w-3.5 h-3.5 text-[#7A8597]" />
                  </a>
                </div>
              </div>

              {/* Quick Rating Summary Bar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 p-5 rounded-2xl bg-[#16191F]/90 border border-[#2A303B]">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center shrink-0">
                    <GoogleBrandIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[#F3F6FA] tabular-nums">4.5 / 5.0</p>
                    <p className="text-xs text-[#A3ADBC]">Average across 459 Google reviews</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#5670FB]/15 border border-[#5670FB]/35 flex items-center justify-center shrink-0">
                    <AmbitionBoxBrandIcon className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[#F3F6FA] tabular-nums">4.8 / 5.0</p>
                    <p className="text-xs text-[#A3ADBC]">AmbitionBox employee &amp; culture rating</p>
                  </div>
                </div>
                <div className="flex flex-col justify-center">
                  <div className="flex items-center justify-between text-xs text-[#CBD5E1] mb-2">
                    <span>4 &amp; 5-star reviews</span>
                    <span className="font-semibold text-[#34D399] tabular-nums">93%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#0F1114] overflow-hidden border border-white/[0.06]">
                    <div className="h-full w-[93%] rounded-full bg-gradient-to-r from-[#38BDF8] to-[#34D399]" />
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 text-xs text-[#94A3B8]">
                <span>
                  Showing {GOOGLE_REVIEWS.length} verified brochure review{GOOGLE_REVIEWS.length === 1 ? '' : 's'}
                  <span className="mx-1.5 text-[#475569]">·</span>
                  Hover any card to spotlight &amp; pause
                </span>
                <button
                  type="button"
                  onClick={() => setReviewsPaused((prev) => !prev)}
                  className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F1114] border border-[#2A303B] text-[11px] font-medium text-[#CBD5E1] hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap shrink-0"
                  aria-label={reviewsPaused ? 'Resume review scroll' : 'Pause review scroll'}
                >
                  {reviewsPaused ? <Play className="w-3 h-3 text-[#34D399]" /> : <Pause className="w-3 h-3 text-[#38BDF8]" />}
                  {reviewsPaused ? 'Resume' : 'Pause'}
                </button>
              </div>

              <div className="marquee-container marquee-mask overflow-hidden py-4 -my-2">
                <div
                  className="review-strip marquee-track-reviews gap-4 items-stretch"
                  data-paused={reviewsPaused ? 'true' : 'false'}
                >
                  {[...GOOGLE_REVIEWS, ...GOOGLE_REVIEWS, ...GOOGLE_REVIEWS, ...GOOGLE_REVIEWS].map((rev, idx) => {
                    const stars = rev.rating ?? 5;
                    return (
                      <article
                        key={`${rev.name}-${idx}`}
                        tabIndex={0}
                        className="review-card w-[252px] sm:w-[272px] shrink-0 bg-[#16191F]/95 backdrop-blur-sm border border-[#2A303B] rounded-xl p-4 flex flex-col justify-between gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-0.5 text-[#FBBF24]" aria-label={`${stars} stars`}>
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3 h-3 ${
                                    i < stars ? 'fill-current text-[#FBBF24]' : 'text-[#475569]'
                                  }`}
                                />
                              ))}
                            </div>
                            <GoogleBrandIcon className="w-3.5 h-3.5 shrink-0" />
                          </div>
                          <p className="text-[13px] text-[#E2E8F0] leading-relaxed">&ldquo;{rev.quote}&rdquo;</p>
                        </div>

                        <div className="flex items-center gap-2.5 pt-3 border-t border-white/[0.07]">
                          {rev.avatarUrl ? (
                            <img
                              src={rev.avatarUrl}
                              alt={rev.name}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/15"
                            />
                          ) : (
                            <span
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 shadow-sm"
                              style={{ backgroundColor: rev.avatarBg }}
                              aria-hidden="true"
                            >
                              {rev.initial}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F3F6FA] truncate">{rev.name}</p>
                            <p className="text-[11px] text-[#94A3B8] truncate">{rev.meta}</p>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* SECTION 5: Programme Mentor & Community */}
        <section id="mentor" className="scroll-mt-24 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-20 lg:py-24 space-y-16">
          <ScrollReveal variant="up">
            <div className="mb-8">
              <p className="text-sm font-medium text-[#38BDF8] mb-2">Guided By Experience</p>
              <h2 className="text-3xl lg:text-4xl font-bold text-[#F3F6FA]">
                Learn directly from industry leadership.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 bg-[#16191F]/92 backdrop-blur-sm border border-[#2A303B] rounded-2xl p-7 lg:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                  <img
                    src={mentorAbbasImg}
                    alt="Mr. Abbas, M.Pharm — Pharmacovigilance Programme Mentor"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-2xl object-cover object-top bg-white border border-[#38BDF8]/50 shrink-0"
                  />
                  <div>
                    <p className="text-xs font-medium text-[#38BDF8] mb-1">Programme Mentor</p>
                    <h3 className="text-2xl font-bold text-[#F3F6FA]">Mr. Abbas, M.Pharm</h3>
                    <p className="text-sm text-[#A3ADBC] mt-1">
                      Manager, Pharmacovigilance · Ex-Cognizant, Quintiles, Accenture
                    </p>
                    <p className="text-xs text-[#CBD5E1] mt-3 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
                      QR-verified internship &amp; project certificates on completion
                    </p>
                  </div>
                </div>
                <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-[#2A303B] pt-4 sm:pt-0 sm:pl-7 shrink-0">
                  <p className="text-3xl font-bold text-[#F3F6FA] tabular-nums">15 yrs</p>
                  <p className="text-xs text-[#A3ADBC]">PV industry exp</p>
                </div>
              </div>

              <div className="lg:col-span-4 bg-[#16191F]/92 backdrop-blur-sm border border-[#2A303B] rounded-2xl p-7 flex flex-col justify-between gap-5">
                <div>
                  <p className="text-xs font-medium text-[#38BDF8] mb-1">Watch It Happen</p>
                  <h3 className="text-lg font-bold text-[#F3F6FA]">Follow Arzon Global</h3>
                  <p className="text-sm text-[#A3ADBC] mt-1 leading-relaxed">
                    Student wins, hiring updates, and live campus stories.
                  </p>
                </div>
                <div className="space-y-2.5">
                  <a
                    href="https://www.instagram.com/arzon.global/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile w-full inline-flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#D62976]/60"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <InstagramBrandIcon className="w-4 h-4 shrink-0" />
                      @arzon.global · 48K followers
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#7A8597]" />
                  </a>
                  <a
                    href="https://www.linkedin.com/company/arzon-global/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile w-full inline-flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#0A66C2]/70"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <LinkedInBrandIcon className="w-4 h-4 shrink-0" />
                      Arzon Global LinkedIn · 2.5K
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#7A8597]" />
                  </a>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* 4-Step Interactive Preview Box — Positioned toward the bottom LEFT of the page as requested */}
          <ScrollReveal variant="up">
            <div
              id="live-walkthrough"
              className="scroll-mt-24 pt-12 border-t border-white/[0.08] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
            >
              <div className="lg:col-span-7 flex items-stretch">
                <HeroCasePreview />
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div>
                  <p className="text-sm font-medium text-[#34D399] mb-2">Interactive Preview</p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#F3F6FA] mb-3">
                    See the 4-step workflow inside a single safety case.
                  </h2>
                  <p className="text-sm text-[#A3ADBC] leading-relaxed">
                    Before you even create an account, explore how a student reads a raw clinic note, checks the four minimum validity fields, selects the right severity and drug–event term, and submits a case for instant feedback.
                  </p>
                </div>

                <ul className="space-y-3 text-sm text-[#CBD5E1]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                    <span>Click any step on the left to pause auto-cycling and inspect it at your own pace.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                    <span>Full 8-tab case forms, MedDRA/WHO Drug concept coding, and E2B XML export unlock after login.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                    <span>100% synthetic training cases — safe to practice, retry, and learn from mistakes.</span>
                  </li>
                </ul>
              </div>
            </div>
          </ScrollReveal>

          {/* Clean Closing Action Banner */}
          <div
            className="relative overflow-hidden border border-[#38BDF8]/30 rounded-2xl"
            style={{
              background:
                'radial-gradient(ellipse 65% 80% at 88% 50%, rgba(16,185,129,0.16), transparent 65%), linear-gradient(120deg, #10141A 0%, #0E1F2F 100%)',
            }}
          >
            <div className="relative p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#F3F6FA] mb-2">
                  Ready to step into your first pharma role?
                </h2>
                <p className="text-sm text-[#CBD5E1] max-w-xl">
                  Sign in with Email &amp; Password or Google as a Student or Admin. Every case draft, score, exam attempt, and reminder saves securely to your account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalPortal('student')}
                disabled={signingIn}
                className="btn-tactile inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap shrink-0"
              >
                {signingIn ? 'Connecting...' : 'Enter as Student'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-6 border-t border-white/[0.08] text-xs text-[#7A8597] space-y-2.5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[#CBD5E1]">
          <a href="tel:+919121283638" className="inline-flex items-center gap-1.5 hover:text-[#38BDF8]">
            <Phone className="w-3.5 h-3.5 text-[#38BDF8]" />
            +91 91212 83638
          </a>
          <a href="mailto:info@arzonglobal.com" className="inline-flex items-center gap-1.5 hover:text-[#38BDF8]">
            <Mail className="w-3.5 h-3.5 text-[#38BDF8]" />
            info@arzonglobal.com
          </a>
          <a
            href="https://arzonglobal.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-[#38BDF8]"
          >
            <Globe className="w-3.5 h-3.5 text-[#38BDF8]" />
            arzonglobal.com
          </a>
        </div>
        <p className="leading-relaxed">
          {TRANSPARENCY_DISCLAIMER} Hiring decisions are always made by employers; placement support and recruitment simulation help you prepare. Source for reviews, stats, and recognition: Arzon Global PIEP Brochure (Dec 2026).
        </p>
      </footer>

      <AuthAccessModal
        open={authModalPortal !== null}
        initialPortal={authModalPortal || 'student'}
        onClose={() => setAuthModalPortal(null)}
      />

      <ScrollToTopButton />
    </div>
  );
}
