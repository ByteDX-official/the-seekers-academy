import { displayTimeRange } from '../shared/time-display'
import { InstallAction } from './Install'
import { LanguagePicker } from './Language'
import { ArrowDownRight, ArrowRight, BookOpen, GraduationCap, MessageCircle, CalendarDays, Code2, MapPin } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api, useApi } from './api'
import { useLite } from './device'
import { asDate, asMoney, Brand, check, codePoster, Empty, FormDialog, Input, Load, poster, Textarea, val, Check, type Option } from './ui'

const Cap=lazy(()=>import('./Cap'))
type Course={id:string;title:string;description:string;duration:string;fee:number;start_on:string|null;end_on:string|null;availability:string}
type Profile={name:string;director:string;introduction:string;whatsapp:string;address:string;session_start?:string;session_end?:string}
type PublicInfo={profile:Profile;classes:{name:string}[];achievements:{id:string;title:string;description:string;photo:number}[];courses:Course[];promotions:{id:string;title:string;description:string;link:string|null}[]}
function BookScene() {
  const {lite}=useLite()
  const reduced=useReducedMotion()
  const ref=useRef<HTMLDivElement>(null)
  const [visible,setVisible]=useState(false)
  const [webgl,setWebgl]=useState(false)
  useEffect(()=>{
    if(!ref.current || lite || reduced) return
    const observer=new IntersectionObserver(entries=>{
      const show=entries.some(entry=>entry.isIntersecting)&&!document.hidden
      setVisible(show)
      if(show) {
        const canvas=document.createElement('canvas')
        const context=canvas.getContext('webgl2')
        setWebgl(Boolean(context))
        context?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    })
    observer.observe(ref.current)
    const pause=()=>{if(document.hidden)setVisible(false);else if(ref.current) {observer.unobserve(ref.current);observer.observe(ref.current)}}
    document.addEventListener('visibilitychange',pause)
    return()=>{observer.disconnect();document.removeEventListener('visibilitychange',pause)}
  },[lite,reduced])
  const fallback=<GraduationCap className="static-cap" strokeWidth={1} size={180}/>
  return <div className="book-scene" ref={ref} aria-hidden="true">{visible&&webgl&&!lite&&!reduced?<Suspense fallback={fallback}><Cap/></Suspense>:fallback}</div>
}
function Inquiry({course,options=[]}:{course?:Course;options?:Option[]}) {
  const {t}=useTranslation()
  return <FormDialog title={course?'Ask about course':'Admissions inquiry'} label={course?'Register interest':'Ask about admission'} icon={<MessageCircle size={18}/>}
    button="Send inquiry" save={f=>{
      if(!check(f,'consent')) throw new Error('Confirm that the academy can contact you about this inquiry.')
      return api('/public/inquiries','POST',{courseId:course?.id??(val(f,'course')||null),name:val(f,'name'),contact:val(f,'contact'),message:val(f,'message'),consent:true})
    }}>
    <Input label="Your name" name="name" required/><Input label="Phone or email" name="contact" required/>
    {options.length>0&&<label className="field">{t('Course')}<select name="course"><option value="">{t('Academy admissions')}</option>{options.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>}
    <Textarea label="How can we help?" name="message"/><Check name="consent" label="The academy may contact me about my inquiry"/>
  </FormDialog>
}
export default function Public({profile=false,code=false}:{profile?:boolean;code?:boolean}) {
  const {t,i18n}=useTranslation()
  const query=useApi<PublicInfo>('/public/profile')
  const {lite}=useLite()
  const reduced=useReducedMotion()
  return <div className={'public-site '+(code?'code-site':'')}>
    <header className="public-header"><Brand/><nav aria-label={t('Public profile')}><Link to="/academy">{t('Academy')}</Link><Link to="/code-minor">{t('Code Minor')}</Link></nav><div className="button-group">
      <LanguagePicker/>
      <Link to="/portal" className="button primary">{t('Open portal')} <ArrowRight size={18}/></Link>
    </div></header>
    <main>
    {code?<><section className="public-hero code-hero"><div><span className="eyebrow">{t('Code Minor')}</span><h1>{t('Skills today.')}<br/>{t('Better tomorrow.')}</h1><p>{t('Explore seasonal computer courses from The Seeker’s Academy.')}</p><a className="button primary" href="#courses">{t('Explore courses')} <ArrowDownRight size={18}/></a></div>
      <motion.img className="public-poster" src={codePoster} alt={t("Original Code Minor skills and training poster")} initial={reduced||lite?false:{opacity:.86,y:12}} whileInView={{opacity:1,y:0}} viewport={{once:true}} whileHover={reduced||lite?undefined:{rotateY:-5,rotateX:3}}/></section>
      <section className="public-section" id="courses"><h2>{t('Course catalogue')}</h2><Load query={query}>{data=>data.courses.length?<div className="public-grid">{data.courses.map(course=><article className="public-card" key={course.id}><Code2 size={26}/><h3>{course.title}</h3><p>{course.description}</p><div className="meta-row"><span>{course.duration}</span><span>{asMoney(course.fee)}</span><span>{course.availability}</span></div>
        {course.start_on&&<p><CalendarDays size={16}/> {asDate(course.start_on,i18n.language)}{course.end_on&&' – '+asDate(course.end_on,i18n.language)}</p>}<Inquiry course={course}/></article>)}</div>:<Empty>New courses will appear here when the academy opens registration.</Empty>}</Load></section></>:
      <><section className="public-hero"><div><span className="eyebrow">{t('The Seeker’s Academy')}</span>
        <h1>{profile?<>{t('Focused learning.')}<br/>{t('Steady progress.')}</>:<>{t('Make every')}<br/>{t('lesson count')}<span className="gold-text">.</span></>}</h1>
        <p>{t(profile?'Explore the academy, offered classes and verified student achievements.':'Attendance, learning progress and academy updates in one place for students and their families.')}</p>
        <div className="button-group">{profile?<Inquiry/>:<Link className="button primary" to="/portal">{t('Open your portal')} <ArrowRight size={19}/></Link>}
        {!profile&&<Link className="button outline light-outline" to="/academy">{t('Explore the academy')}</Link>}</div>
        {!profile&&<div className="public-install"><InstallAction compact/></div>}
      </div>{profile?<img className="public-poster academy-poster" src={poster} alt={t("Original The Seeker’s Academy admissions poster")}/>:<BookScene/>}</section>
      <section className="public-section"><Load query={query}>{data=><>
        <div className="public-overview"><div><span className="eyebrow">{t('About the academy')}</span><h2>{t('Focus. Learn. Achieve.')}</h2>
          <p>{data.profile.introduction||t('The Seeker’s Academy supports students with individual attention, written practice and preparation for physical examinations.')}</p>
          <p><GraduationCap size={19}/> {t('Managing Director')} · {data.profile.director}</p>
          {data.profile.session_start&&data.profile.session_end&&<p><CalendarDays size={18}/> {t('Academy hours')} · <bdi>{displayTimeRange(data.profile.session_start,data.profile.session_end,i18n.language)}</bdi> PKT</p>}
          {data.profile.address&&<p><MapPin size={18}/> {data.profile.address}</p>}
          {data.profile.whatsapp&&<a className="button outline" href={'https://wa.me/'+data.profile.whatsapp.replace(/^\+/u,'')} target="_blank" rel="noreferrer"><MessageCircle size={18}/> {t('Official WhatsApp')}</a>}
        </div><div className="public-card"><BookOpen size={28}/><h3>{t('Offered classes')}</h3>
          <div className="chips">{data.classes.map(row=><span key={row.name}>{row.name}</span>)}</div>
          {!data.classes.length&&<p>{t('Ask the academy about available classes.')}</p>}<Inquiry options={data.courses.map(row=>({id:row.id,name:row.title}))}/></div></div>
        {data.promotions.length>0&&<section className="public-achievements"><h2>{t('Academy news')}</h2><div className="public-grid">
          {data.promotions.map(row=><article className="public-card" key={row.id}><h3>{row.title}</h3><p>{row.description}</p>
            {row.link&&<a target="_blank" rel="noreferrer" href={row.link} className="button outline">{t('Open link')}</a>}
          </article>)}
        </div></section>}
        {data.achievements.length>0&&<section className="public-achievements"><h2>{t('Academy')}{t("achievements")}</h2><div className="public-grid">{data.achievements.map(row=><article className="public-card" key={row.id}>
          {Boolean(row.photo)&&<img src={'/api/public/achievements/'+encodeURIComponent(row.id)+'/photo'} alt="" loading="lazy" className="achievement-photo"/>}
          <h3>{row.title}</h3><p>{row.description}</p></article>)}</div></section>}
      </>}</Load></section></>}
    </main>
    <footer className="public-footer"><Brand/><Link to="/academy">{t('Academy')}{t("profile")}</Link><Link to="/code-minor">{t('Code Minor')}</Link><Link to="/access">{t('Owner access')}</Link></footer>
  </div>
}
