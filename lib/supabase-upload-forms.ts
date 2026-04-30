//admin-spc-website-main\lib\supabase-upload-forms.ts
import { supabase } from '@/lib/supabase/client' 

const FORMS_FOLDER_MAP: Record<string, string> = {
  'business-permits-licensing': 'permits_licensing',
  'city-planning-development': 'planning_development',
  'building-official': 'building_official',
  'civil-society-organizations': 'society_organizations',
  'senior-citizens-affairs': 'senior_affairs',
}

export async function uploadFormDocument(file: File, category: string) {
  try {
    const folder = FORMS_FOLDER_MAP[category] ?? 'others'
    const fileExt = file.name.split('.').pop()
    const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`
    const filePath = `${folder}/${fileName}`

    // This now uses the browser-safe client
    const { data, error } = await supabase.storage
      .from('forms')
      .upload(filePath, file, { cacheControl: '3600', upsert: false })

    if (error) throw error

    return { success: true, path: data.path }
  } catch (error: any) {
    console.error('Upload Error:', error.message)
    return { success: false, error: error.message }
  }
}