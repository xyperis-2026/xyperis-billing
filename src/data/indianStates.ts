export interface IndianState {
  code: string;
  name: string;
}

export const INDIAN_STATES: IndianState[] = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '28', name: 'Andhra Pradesh' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh (New)' },
  { code: '38', name: 'Ladakh' },
  { code: '96', name: 'Foreign / Export of Services (Zero-Rated)' },
];

export interface ItServiceSac {
  sac: string;
  name: string;
  description: string;
  defaultGstRate: number;
}

export const COMMON_IT_SAC_CODES: ItServiceSac[] = [
  {
    sac: '998313',
    name: 'Information Technology Consulting Services',
    description: 'Advisory, cloud strategy, infrastructure architecture & audit',
    defaultGstRate: 18,
  },
  {
    sac: '998314',
    name: 'Information Technology Design and Development',
    description: 'Custom web apps, mobile apps, SaaS platform programming & UI/UX',
    defaultGstRate: 18,
  },
  {
    sac: '998315',
    name: 'Hosting and Infrastructure Provisioning Services',
    description: 'Cloud hosting, AWS/GCP DevOps, Database management & CDN',
    defaultGstRate: 18,
  },
  {
    sac: '998316',
    name: 'IT Infrastructure and Network Management Services',
    description: 'Ongoing server monitoring, 24/7 SRE, incident response',
    defaultGstRate: 18,
  },
  {
    sac: '998319',
    name: 'Other Information Technology Services n.e.c.',
    description: 'Data engineering, AI model fine-tuning, automated QA testing',
    defaultGstRate: 18,
  },
  {
    sac: '998712',
    name: 'Maintenance and Repair of Computer Systems',
    description: 'Annual Maintenance Contract (AMC), software patching & bug fixes',
    defaultGstRate: 18,
  },
];
