import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import {
  Activity, ArrowLeft, ArrowRight, Award, BookMarked, BookOpen, Check, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Code2, Compass, Download, FileCheck2, FileText,
  Filter, GraduationCap, LockKeyhole, LogOut, MessageCircle, Moon, Play, Plus, Search,
  Send, Settings2, ShieldCheck, Sun, Users, Video, X, Trophy,
  ImagePlus, Trash2, ClipboardList, UserRound, Star,
} from 'lucide-react'
import { api, clearTokens, hasToken, listFrom, setTokens } from './api'

const ROLE_LABELS = { student: 'Студент', teacher: 'Преподаватель', admin: 'Администратор' }
const LEVEL_LABELS = { beginner: 'Начальный', intermediate: 'Средний', advanced: 'Продвинутый' }
const ACCENTS = ['violet', 'mint', 'coral', 'blue', 'amber']
const CATEGORIES = ['Все направления', 'Веб-разработка', 'Программирование', 'Backend', 'Дизайн', 'Данные', 'Аналитика', 'Инфраструктура', 'Языки']

function nameOf(user) {
  return user?.display_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.username || 'Пользователь'
}
function initials(value = '') { return value.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U' }
function fmtDate(value) { if (!value) return 'Без дедлайна'; return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(value)) }
function fmtDateTime(value) { if (!value) return ''; return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) }
function errorText(error) { return error?.message || 'Что-то пошло не так. Попробуйте ещё раз.' }

function AuthDialog({ onClose, onAuth, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode)
  const [form, setForm] = useState({ username: '', password: '', email: '', first_name: '', last_name: '', password_confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (mode === 'register') {
        await api('/auth/register/', { method: 'POST', body: JSON.stringify({ username: form.username, email: form.email, first_name: form.first_name, last_name: form.last_name, password: form.password, password_confirm: form.password_confirm }) })
      }
      const tokens = await api('/auth/token/', { method: 'POST', body: JSON.stringify({ username: form.username, password: form.password }) })
      setTokens(tokens)
      const me = await api('/auth/me/')
      onAuth(me)
      onClose()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title" onMouseDown={(e) => e.stopPropagation()}>
      <button className="modal-close icon-plain" type="button" onClick={onClose} aria-label="Закрыть"><X size={19}/></button>
      <div className="dialog-brand"><div className="brand-symbol"><img className="brand-image" src="/levora-symbol.png" alt="" /></div><strong>Levora</strong></div>
      <h2 id="auth-dialog-title">{mode === 'login' ? 'Войти в аккаунт' : 'Создать аккаунт'}</h2>
      <p className="auth-desc">{mode === 'login' ? 'Войдите, чтобы записаться на курс и сохранять прогресс.' : 'Регистрация бесплатная. После регистрации вы получите аккаунт студента.'}</p>
      <form className="dialog-form" onSubmit={submit}>
        {mode === 'register' && <div className="form-two"><label>Имя<input required value={form.first_name} onChange={(e) => update('first_name', e.target.value)}/></label><label>Фамилия<input required value={form.last_name} onChange={(e) => update('last_name', e.target.value)}/></label></div>}
        <label>Логин<input required autoComplete="username" value={form.username} onChange={(e) => update('username', e.target.value)} placeholder="Логин"/></label>
        {mode === 'register' && <label>Email<input type="email" required value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="you@example.com"/></label>}
        <label>Пароль<input type="password" required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="Пароль"/></label>
        {mode === 'register' && <label>Повторите пароль<input type="password" required value={form.password_confirm} onChange={(e) => update('password_confirm', e.target.value)} placeholder="Повторите пароль"/></label>}
        {error && <div className="alert-error">{error}</div>}
        <button className="button button-primary button-full" disabled={busy}>{busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Зарегистрироваться'} <ArrowRight size={16}/></button>
      </form>
      <div className="auth-switch">{mode === 'login' ? 'Нет аккаунта?' : 'Уже зарегистрированы?'} <button type="button" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login') }}>{mode === 'login' ? 'Создать аккаунт' : 'Войти'}</button></div>
    </section>
  </div>
}

function Shell({ user, theme, toggleTheme, onLogout, onAuth, onProfileUpdated }) {
  const [search, setSearch] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const navigate = useNavigate()
  const doSearch = (event) => { event.preventDefault(); navigate(`/?q=${encodeURIComponent(search)}`) }
  const openAuth = (mode = 'login') => { setAuthMode(mode); setAuthOpen(true) }
  return <div className="app-shell">
    <header className="site-header">
      <div className="site-header-inner">
        <NavLink to="/" className="header-brand" aria-label="Levora — главная">
          <span className="brand-symbol"><img className="brand-image" src="/levora-symbol.png" alt="" /></span>
          <span className="header-brand-copy"><strong>Levora</strong><small>ОНЛАЙН-ОБУЧЕНИЕ</small></span>
        </NavLink>
        <nav className="header-nav" aria-label="Основная навигация">
          <NavLink to="/" end>Главная</NavLink>
          {user && <NavLink to="/my-courses">{user.role === 'admin' ? 'Все курсы' : 'Мои курсы'}</NavLink>}
          {user?.role === 'student' && <NavLink to="/tasks">Задания</NavLink>}
          {user && user.role !== 'admin' && <NavLink to="/messages">Сообщения</NavLink>}
          {user?.role === 'teacher' && <NavLink to="/review">История работ</NavLink>}
          {user?.role === 'admin' && <NavLink to="/users">Пользователи</NavLink>}
        </nav>
        <div className="header-actions">
          <form className="header-search" onSubmit={doSearch} role="search"><Search size={16}/><input aria-label="Поиск курсов" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Найти курс"/></form>
          <button className="header-icon-button" onClick={toggleTheme} title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} aria-label="Переключить тему">{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
          {user ? <div className="profile-menu-wrap">
            <button className={`profile-trigger ${profileOpen ? 'active' : ''}`} onClick={() => setProfileOpen((v) => !v)} aria-expanded={profileOpen} aria-label="Меню пользователя"><span className="top-avatar">{initials(nameOf(user))}</span><ChevronDown size={14}/></button>
            {profileOpen && <div className="profile-dropdown"><div className="profile-dropdown-user"><strong>{nameOf(user)}</strong><small>{ROLE_LABELS[user.role]}</small></div><button onClick={() => { setProfileOpen(false); navigate('/my-courses') }}><BookOpen size={16}/> {user.role === 'admin' ? 'Все курсы' : 'Мои курсы'}</button>{user.role === 'teacher' && <button onClick={() => { setProfileOpen(false); navigate('/teacher-profile') }}><UserRound size={16}/> Профиль преподавателя</button>}{user.role === 'student' && <button onClick={() => { setProfileOpen(false); navigate('/certificates') }}><Award size={16}/> Сертификаты</button>}{user.role === 'admin' && <button onClick={() => { setProfileOpen(false); navigate('/users') }}><Users size={16}/> Пользователи</button>}<button className="logout-item" onClick={() => { setProfileOpen(false); onLogout() }}><LogOut size={16}/> Выйти из аккаунта</button></div>}
          </div> : <div className="header-auth-actions"><button className="button button-secondary" onClick={() => openAuth('login')}>Войти</button><button className="button button-primary" onClick={() => openAuth('register')}>Регистрация</button></div>}
        </div>
      </div>
    </header>
    <main className="page-wrap"><Outlet context={{ user, onRequireAuth: () => openAuth('login'), onProfileUpdated }}/></main>
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onAuth={onAuth}/>}
  </div>
}

function PageHeading({ title, description, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>
}

function AuthenticatedOutlet({ user }) {
  const context = useOutletContext()
  return user ? <Outlet context={context} /> : <Navigate to="/" replace />
}

function CatalogFilter({ label, value, options, onChange, Icon }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const selected = options.find((option) => option.value === value) || options[0]

  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return <div className={`catalog-filter ${open ? 'is-open' : ''}`} ref={rootRef}>
    <button type="button" className="catalog-filter-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((state) => !state)}>
      {Icon && <Icon size={16} aria-hidden="true"/>}
      <span className="catalog-filter-value"><small>{label}</small><strong>{selected?.label || label}</strong></span>
      <ChevronDown size={15} className="catalog-filter-chevron"/>
    </button>
    {open && <div className="catalog-filter-menu" role="listbox" aria-label={label}>
      {options.map((option) => <button type="button" role="option" aria-selected={value === option.value} className={`catalog-filter-option ${value === option.value ? 'is-selected' : ''}`} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>
        <span><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
        {value === option.value && <Check size={16} />}
      </button>)}
    </div>}
  </div>
}

function CourseCard({ course, onOpen, compact = false }) {
  const accent = ACCENTS.includes(course.accent) ? course.accent : 'violet'
  const teacherLine = [course.teacher_profile?.academic_title, course.teacher_profile?.position, course.teacher_profile?.headline].filter(Boolean).join(' · ') || 'Преподаватель курса'
  const ratingCount = Number(course.rating_count || 0)
  const ratingAverage = course.rating_average === null || course.rating_average === undefined ? null : Number(course.rating_average)
  return <article className={`course-card ${compact ? 'course-card-compact' : ''}`} onClick={() => onOpen(course)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(course)}>
    <div className={`course-cover cover-${accent}`}>
      {course.cover_image ? <img className="course-cover-photo" src={course.cover_image} alt={`Обложка курса ${course.title}`} loading="lazy"/> : <div className="cover-art"><div className="cover-orbit orbit-a"/><div className="cover-orbit orbit-b"/><div className="cover-glyph">{course.category === 'Дизайн' ? '◌' : course.category === 'Данные' || course.category === 'Аналитика' ? '▥' : course.category === 'Инфраструктура' ? '⌘' : course.category === 'Языки' ? 'Aa' : course.code?.includes('PY') ? 'Py' : course.code?.includes('SQL') ? '↗' : '</>'}</div></div>}
      <div className="cover-top"><span className="cover-category">{course.category || 'Курс'}</span><span className={`course-rating-badge ${ratingCount ? '' : 'is-unrated'}`} title={ratingCount ? `Средняя оценка ${ratingAverage?.toFixed(2)} из 5 по ${ratingCount} отзывам` : 'Пока нет оценок'}>{ratingCount ? <><Star size={12} fill="currentColor"/><strong>{ratingAverage?.toFixed(1)}</strong><small>({ratingCount})</small></> : <><Star size={12}/><span>Нет оценок</span></>}</span></div>
      <span className="cover-index">{course.code || 'OPEN COURSE'}</span>
    </div>
    <div className="course-card-body"><div className="course-card-top"><span>{LEVEL_LABELS[course.level] || 'Для всех'}</span><span><Clock3 size={12}/> {course.duration_hours || 12} ч</span></div><h3>{course.title}</h3><p>{course.subtitle || course.description}</p><div className="course-card-bottom"><div className="teacher-mini"><div className="avatar avatar-xs">{initials(course.teacher_name)}</div><div className="teacher-mini-copy"><strong>{course.teacher_name || 'Команда курса'}</strong><small title={teacherLine}>{teacherLine}</small></div></div><span className="course-students"><Users size={13}/> {course.enrolled_count || 0}</span></div>{course.is_enrolled && <div className="course-progress"><span style={{ width: `${course.progress_percent || 0}%` }}/></div>}</div>
  </article>
}

function CatalogPage() {
  const { user } = useOutletContext()
  const location = useLocation()
  const navigate = useNavigate()
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState(new URLSearchParams(location.search).get('q') || '')
  useEffect(() => { setQuery(new URLSearchParams(location.search).get('q') || '') }, [location.search])
  const [category, setCategory] = useState('Все направления')
  const [level, setLevel] = useState('')
  const [ordering, setOrdering] = useState('rating')
  const [onlyMine, setOnlyMine] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const params = new URLSearchParams()
      if (query.trim()) params.set('search', query.trim())
      if (category !== 'Все направления') params.set('category', category)
      if (level) params.set('level', level)
      if (onlyMine) params.set('mine', '1')
      params.set('ordering', ordering)
      const response = await api(`/courses/?${params}`)
      setCourses(listFrom(response))
    } catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [query, category, level, ordering, onlyMine])
  useEffect(() => { const timer = setTimeout(load, 180); return () => clearTimeout(timer) }, [load])
  const categoryOptions = CATEGORIES.map((item) => ({ value: item, label: item }))
  const levelOptions = [
    { value: '', label: 'Любой уровень' },
    { value: 'beginner', label: 'Начальный' },
    { value: 'intermediate', label: 'Средний' },
    { value: 'advanced', label: 'Продвинутый' },
  ]
  const orderingOptions = [
    { value: 'rating', label: 'Сначала лучшие', description: 'С учётом оценки и числа отзывов' },
    { value: 'popular', label: 'Самые популярные', description: 'По числу записавшихся' },
    { value: 'newest', label: 'Сначала новые', description: 'По дате публикации' },
  ]
  return <><PageHeading title="Каталог курсов" action={user?.role === 'teacher' ? <button className="button button-primary" onClick={() => navigate('/my-courses')}><Plus size={16}/> Создать курс</button> : null}/>
    <div className="catalog-controls">
      <div className="search-box"><Search size={18}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Какому навыку хотите научиться?"/></div>
      <CatalogFilter label="Направление" value={category} options={categoryOptions} onChange={setCategory} Icon={Filter}/>
      <CatalogFilter label="Уровень" value={level} options={levelOptions} onChange={setLevel}/>
      <CatalogFilter label="Сортировка" value={ordering} options={orderingOptions} onChange={setOrdering} Icon={Star}/>
    </div>
    {user?.role === 'student' && <div className="catalog-tabs"><button className={!onlyMine ? 'active' : ''} onClick={() => setOnlyMine(false)}>Все курсы</button><button className={onlyMine ? 'active' : ''} onClick={() => setOnlyMine(true)}>Моё обучение</button><span>{courses.length} программ</span></div>}
    {error && <div className="alert-error">{error}</div>}
    {loading ? <LoadingState/> : courses.length ? <div className="course-grid">{courses.map((course) => <CourseCard key={course.id} course={course} onOpen={(item) => navigate(`/courses/${item.id}`)}/>)}</div> : <EmptyState icon={Search} title="Ничего не найдено" text="Попробуйте изменить запрос или выбрать другое направление." action={<button className="button button-secondary" onClick={() => { setQuery(''); setCategory('Все направления'); setLevel(''); setOrdering('rating') }}>Сбросить фильтры</button>}/>}
  </>
}

function CoursePage() {
  const { id } = useParams()
  const { user, onRequireAuth } = useOutletContext()
  const navigate = useNavigate()
  const [manageMode, setManageMode] = useState('')
  const [manageTarget, setManageTarget] = useState(null)
  const [courseAssignments, setCourseAssignments] = useState([])
  const [course, setCourse] = useState(null)
  const [modules, setModules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [c, m] = await Promise.all([
        api(`/courses/${id}/`),
        api(`/courses/${id}/curriculum/`),
      ])
      setCourse(c)
      setModules(listFrom(m))
      if (user?.role === 'student' || (user?.role === 'teacher' && Number(c.teacher) === Number(user.id))) {
        const assignments = await api(`/assignments/?course=${id}`).catch(() => [])
        setCourseAssignments(listFrom(assignments))
      } else {
        setCourseAssignments([])
      }
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }, [id, user?.id])

  useEffect(() => { load() }, [load])
  const isEnrolled = course?.is_enrolled
  const isAuthor = user?.role === 'teacher' && Number(course?.teacher) === Number(user.id)
  const isAdmin = user?.role === 'admin'
  const canManage = Boolean(isAuthor)
  const canDelete = Boolean(isAdmin)
  const canOpenAllLessons = Boolean(isEnrolled || canManage || isAdmin)
  const allLessons = modules.flatMap((m) => m.lessons || [])
  const completed = allLessons.filter((lesson) => lesson.is_completed).length
  const progress = course?.progress_percent || 0

  const handleEnroll = async () => {
    if (!user) { onRequireAuth?.(); return }
    if (user.role !== 'student') { setError('Записаться на курс можно из аккаунта студента.'); return }
    setBusy(true)
    setError('')
    try {
      await api(`/courses/${id}/enroll/`, { method: 'POST' })
      await load()
      setNotice('Вы записаны на курс. Все уроки и задания теперь доступны.')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const startChat = async () => {
    if (!user) { onRequireAuth?.(); return }
    setError('')
    try {
      const conversation = await api('/conversations/', { method: 'POST', body: JSON.stringify({ course: Number(id) }) })
      navigate(`/messages?conversation=${conversation.id}`)
    } catch (e) {
      setError(errorText(e))
    }
  }

  const requestCertificate = async () => {
    if (!user) { onRequireAuth?.(); return }
    setBusy(true)
    setError('')
    try {
      const certificate = await api(`/courses/${id}/certificate/`, { method: 'POST' })
      setNotice(`Сертификат сформирован. Код: ${String(certificate.code).slice(0, 18).toUpperCase()}`)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const openManager = (mode, target = null) => { setManageTarget(target); setManageMode(mode) }
  const openLesson = (lesson) => {
    if (canOpenAllLessons || lesson.is_preview) navigate(`/learn/${lesson.id}`)
    else if (!user) onRequireAuth?.()
    else setNotice('Запишитесь на курс, чтобы открыть этот урок.')
  }
  const removeCourseItem = async (type, item, label) => {
    if (!window.confirm(`Удалить «${label}»? Это действие нельзя отменить.`)) return
    try { await api(`/${type}/${item.id}/`, { method: 'DELETE' }); setNotice('Материал удалён.'); await load() }
    catch (e) { setError(errorText(e)) }
  }
  const deleteCourse = async () => {
    const confirmed = window.confirm(`Удалить курс «${course.title}» вместе с модулями, уроками, заданиями и записями студентов? Это действие необратимо.`)
    if (!confirmed) return
    try { await api(`/courses/${course.id}/`, { method: 'DELETE' }); navigate('/', { replace: true }) }
    catch (e) { setError(errorText(e)) }
  }

  if (loading) return <LoadingState />
  if (error && !course) {
    return <><button className="back-link" onClick={() => navigate('/catalog')}><ArrowLeft size={15}/> Назад к каталогу</button><div className="alert-error">{error}</div></>
  }
  if (!course) return <EmptyState icon={BookOpen} title="Курс не найден" text="Возможно, курс был архивирован или удалён." />

  return (
    <>
      <button className="back-link" onClick={() => navigate('/catalog')}><ArrowLeft size={15}/> Все курсы</button>
      <section className={`course-hero course-hero-${course.accent || 'violet'} ${course.cover_image ? 'course-hero-has-photo' : ''}`}>
        {course.cover_image && <img className="course-hero-photo" src={course.cover_image} alt={`Обложка курса ${course.title}`}/>}
        <div className="course-hero-copy">
          <div className="eyebrow"><span/>{course.category} · {LEVEL_LABELS[course.level]}</div>
          <h1>{course.title}</h1>
          <p className="course-subtitle">{course.subtitle}</p>
          <div className="course-hero-meta">
            <span><Clock3 size={15}/>{course.duration_hours} часов</span>
            <span><BookOpen size={15}/>{course.modules_count || modules.length} модулей</span>
            <span><Users size={15}/>{course.enrolled_count || 0} слушателей</span>
          </div>
          <div className="course-author-line">
            <div className="avatar">{initials(course.teacher_name)}</div>
            <div><small>АВТОР КУРСА</small><strong>{course.teacher_name}</strong><em>{[course.teacher_profile?.academic_title, course.teacher_profile?.position, course.teacher_profile?.headline].filter(Boolean).join(' · ') || 'Преподаватель курса'}</em></div>
          </div>
        </div>
        <div className="course-hero-art">
          <div className="course-hero-planet"><span>{course.code?.split('-')[0] || 'OC'}</span></div>
          <div className="planet-orbit orbit-1"/><div className="planet-orbit orbit-2"/>
          <div className="planet-star star-1">✦</div><div className="planet-star star-2">✧</div>
        </div>
      </section>

      {(canManage || canDelete) && <section className="course-manage-toolbar">
        <div><strong>{canDelete ? 'Управление платформой' : 'Управление курсом'}</strong><span>{canDelete ? 'Администратор может удалить курс целиком.' : 'Редактируйте программу, добавляйте модули, уроки и задания.'}</span></div>
        <div className="course-manage-actions">
          {canManage && <><button className="button button-secondary" onClick={() => openManager('edit')}>Настройки курса</button><button className="button button-secondary" onClick={() => openManager('module')}><Plus size={15}/> Модуль</button><button className="button button-secondary" onClick={() => openManager('lesson')}><Plus size={15}/> Урок</button><button className="button button-primary" onClick={() => openManager('assignment')}><Plus size={15}/> Задание</button></>}
          {canDelete && <button className="button button-danger" onClick={deleteCourse}><Trash2 size={15}/> Удалить курс</button>}
        </div>
      </section>}

      <div className="course-detail-grid">
        <div className="course-main-content">
          <section className="content-block">
            <div className="eyebrow"><span/> О ПРОГРАММЕ</div>
            <h2>Чему вы научитесь</h2>
            <p className="course-long-desc">{course.description}</p>
            <div className="outcomes-grid">
              {(course.outcomes || []).map((item) => <div key={item}><CheckCircle2 size={17}/><span>{item}</span></div>)}
            </div>
          </section>
          {course.teacher_profile && <section className="instructor-profile-card">
            <div className="instructor-profile-top"><div className="instructor-avatar">{initials(course.teacher_profile.name)}</div><div className="instructor-name-block"><span className="eyebrow"><span/> АВТОР И ПРЕПОДАВАТЕЛЬ</span><h2>{course.teacher_profile.name}</h2><p>{[course.teacher_profile.academic_title, course.teacher_profile.position, course.teacher_profile.headline].filter(Boolean).join(' · ') || 'Преподаватель курса'}</p></div><Trophy className="instructor-verified" size={24}/></div>
            {course.teacher_profile.bio && <p className="instructor-bio">{course.teacher_profile.bio}</p>}
            {(course.teacher_profile.position || course.teacher_profile.headline || course.teacher_profile.academic_title) && <div className="instructor-facts"><div><strong>Профессиональный профиль</strong><span>{[course.teacher_profile.academic_title, course.teacher_profile.position, course.teacher_profile.headline].filter(Boolean).join(' · ')}</span></div></div>}
            {course.teacher_profile.credentials?.length > 0 && <div className="instructor-list"><strong><GraduationCap size={16}/> Образование и квалификации</strong><ul>{course.teacher_profile.credentials.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
            {course.teacher_profile.achievements?.length > 0 && <div className="instructor-list"><strong><Trophy size={16}/> Профессиональные достижения</strong><ul>{course.teacher_profile.achievements.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
            {user?.role === 'student' && <button className="button button-secondary" onClick={startChat}><MessageCircle size={15}/> Задать вопрос преподавателю</button>}
          </section>}
          <section className="content-block curriculum-block">
            <div className="curriculum-heading">
              <div><div className="eyebrow"><span/> ПРОГРАММА КУРСА</div><h2>Путь обучения</h2><p>{modules.length} модулей · {allLessons.length || course.lessons_count || '—'} уроков</p></div>
              {isEnrolled && <div className="curriculum-progress"><strong>{progress}%</strong><span>пройдено</span></div>}
            </div>
            {modules.map((module, index) => (
              <div className="module-card" key={module.id}>
                <div className="module-title-row">
                  <span className="module-number">{String(index + 1).padStart(2, '0')}</span>
                  <div><h3>{module.title}</h3><small>{module.lessons?.length || 0} уроков {module.locked_lessons_count ? `· ещё ${module.locked_lessons_count} закрыто` : ''}</small></div>
                  {canManage && <div className="content-item-actions"><button className="icon-plain" title="Изменить модуль" onClick={() => openManager('edit-module', module)}><Settings2 size={15}/></button><button className="icon-plain danger-icon" title="Удалить модуль" onClick={() => removeCourseItem('modules', module, module.title)}><X size={15}/></button></div>}
                  {!canManage && <ChevronDown size={17}/> }
                </div>
                <div className="module-lessons">
                  {(module.lessons || []).map((lesson) => (
                    <div className="lesson-row-wrap" key={lesson.id}>
                      <button className={`lesson-row ${lesson.is_completed ? 'lesson-done' : ''}`} onClick={() => openLesson(lesson)}>
                        <span className="lesson-kind">{lesson.kind === 'video' ? <Video size={16}/> : lesson.kind === 'practice' ? <Code2 size={16}/> : <FileText size={16}/>}</span>
                        <span className="lesson-title"><strong>{lesson.title}</strong><small>{lesson.kind === 'video' ? 'Видеолекция' : lesson.kind === 'practice' ? 'Практика' : 'Материал'} · {lesson.duration_minutes} мин</small></span>
                        {lesson.is_completed ? <CheckCircle2 className="lesson-check" size={17}/> : lesson.is_preview ? <span className="preview-label">ПРЕВЬЮ</span> : canOpenAllLessons ? <Play size={15}/> : <LockKeyhole size={15}/>}
                      </button>
                      {canManage && <div className="lesson-row-actions"><button className="icon-plain" title="Изменить урок" onClick={() => openManager('edit-lesson', lesson)}><Settings2 size={14}/></button><button className="icon-plain danger-icon" title="Удалить урок" onClick={() => removeCourseItem('lessons', lesson, lesson.title)}><X size={14}/></button></div>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {!modules.length && <EmptyState icon={BookOpen} title="Программа пока пуста" text="Добавьте первый модуль, чтобы начать собирать курс."/>}
          </section>
          {(canManage || user?.role === 'student') && <section className="content-block course-assignments-block"><div className="content-block-heading"><div><h2>Задания курса</h2><p>{courseAssignments.length} заданий · {canManage ? 'откройте задание, чтобы увидеть ответы студентов' : 'выберите задание, чтобы отправить решение'}</p></div>{canManage && <button className="button button-primary" onClick={() => openManager('assignment')}><Plus size={15}/> Добавить задание</button>}</div>{courseAssignments.length ? <div className="course-assignment-list">{courseAssignments.map((assignment) => <button type="button" className="course-assignment-row course-assignment-link" key={assignment.id} onClick={() => navigate(`/courses/${course.id}/assignments/${assignment.id}`)}><span className="course-assignment-symbol">{assignment.answer_type === 'single' || assignment.answer_type === 'multiple' ? <CheckCircle2 size={17}/> : assignment.answer_type === 'code' ? <Code2 size={17}/> : <FileText size={17}/>}</span><div className="course-assignment-copy"><strong>{assignment.title}</strong><small>{assignment.module_title || 'Без модуля'} · {assignment.answer_type === 'manual' ? 'Развёрнутый ответ' : assignment.answer_type === 'code' ? 'Практика с кодом' : 'Автопроверка'} · {assignment.points} баллов</small></div>{canManage ? <span className={`assignment-pending-count ${assignment.pending_count ? 'has-pending' : ''}`}>{assignment.pending_count || 0} новых</span> : <span className={`assignment-student-status ${assignment.my_submission ? (assignment.my_submission.grade === null ? 'is-pending' : assignment.my_submission.grade >= 70 ? 'is-done' : 'is-rework') : 'is-new'}`}>{getStudentTaskStatus(assignment).label}</span>}<ArrowRight className="course-assignment-arrow" size={17}/></button>)}</div> : <p className="muted-text">В этом курсе пока нет заданий.</p>}</section>}
        </div>

        <aside className="course-side-column">
          <div className="enroll-panel">
            
            {isEnrolled ? (
              <>
                <div className="enroll-state"><CheckCircle2 size={18}/> Вы записаны на курс</div>
                <div className="progress-large">
                  <div><strong>{progress}%</strong><span>пройдено</span></div>
                  <div className="progress-track"><span style={{ width: `${progress}%` }}/></div>
                  <small>{completed} из {allLessons.length} уроков завершено</small>
                </div>
                <button className="button button-primary button-full" onClick={() => { const next = allLessons.find((l) => !l.is_completed) || allLessons[0]; if (next) navigate(`/learn/${next.id}`) }}>Продолжить обучение <ArrowRight size={16}/></button>
                <button className="button button-quiet button-full" onClick={startChat}><MessageCircle size={15}/> Задать вопрос автору</button>
                {progress === 100 && <button className="button button-secondary button-full" disabled={busy} onClick={requestCertificate}><Award size={15}/> Получить сертификат</button>}
              </>
            ) : canManage ? (
              <>
                <div className="enroll-state"><CheckCircle2 size={18}/> Режим автора / администратора</div>
                <h3>Просмотр учебной программы</h3>
                <p>Вы можете открыть все модули и уроки курса для проверки содержания.</p>
                <button className="button button-primary button-full" onClick={() => { const first = allLessons[0]; if (first) navigate(`/learn/${first.id}`) }}>Открыть первый урок <ArrowRight size={16}/></button>
                {canManage && <button className="button button-quiet button-full" onClick={() => openManager('edit')}>Редактировать курс</button>}
              </>
            ) : !user ? (
              <>
                <h3>Запишитесь на курс</h3>
                <p>Войдите или создайте бесплатный аккаунт студента, чтобы открыть все уроки, выполнять задания и сохранять прогресс.</p>
                <button className="button button-primary button-full" onClick={() => onRequireAuth?.()}>Войти и записаться <ArrowRight size={16}/></button>
              </>
            ) : user.role === 'student' ? (
              <>
                <h3>Откройте доступ к полной программе</h3>
                <p>Запишитесь бесплатно и проходите уроки, выполняйте задания и общайтесь с преподавателем.</p>
                <button className="button button-primary button-full" disabled={busy} onClick={handleEnroll}>{busy ? 'Записываем…' : 'Записаться бесплатно'} <ArrowRight size={16}/></button>
              </>
            ) : <><h3>Просмотр курса</h3><p>Запись доступна студентам. Вы можете просмотреть открытые материалы курса.</p></>}
          </div>
          <div className="course-facts">
            <div><ShieldCheck size={16}/><span>Доступ к материалам после записи</span></div>
            <div><Activity size={16}/><span>Отслеживание прогресса</span></div>
            <div><MessageCircle size={16}/><span>Связь с преподавателем</span></div>
            <div><Award size={16}/><span>Сертификат после завершения</span></div>
          </div>
        </aside>
      </div>
      <CourseReviews courseId={course.id} user={user} isEnrolled={Boolean(isEnrolled)} onRequireAuth={onRequireAuth}/>
      {manageMode && <CourseManageDialog mode={manageMode} course={course} modules={modules} target={manageTarget} onClose={() => { setManageMode(''); setManageTarget(null) }} onSaved={async (message) => { setManageMode(''); setManageTarget(null); setNotice(message); await load() }} />}
      {notice && <div className="alert-success"><CheckCircle2 size={16}/>{notice}</div>}
      {error && <div className="alert-error">{error}</div>}
    </>
  )
}

function CourseManageDialog({ mode, course, modules, target, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [coverFile, setCoverFile] = useState(null)
  const [form, setForm] = useState(() => ({
    title: course.title || '', code: course.code || '', subtitle: course.subtitle || '', category: course.category || 'Веб-разработка', level: course.level || 'beginner', duration_hours: course.duration_hours || 12, description: course.description || '', outcomes: (course.outcomes || []).join('\n'),
    module: target?.module || (modules[0]?.id ? String(modules[0].id) : ''), lesson: '', module_title: target?.title || '', module_description: target?.description || '', module_order: target?.order || modules.length + 1,
    lesson_title: target?.title || '', lesson_kind: target?.kind || 'article', lesson_content: target?.content || '', video_url: target?.video_url || '', duration_minutes: target?.duration_minutes || 8, is_preview: target?.is_preview || false,
    assignment_title: target?.title || '', assignment_description: target?.description || '', answer_type: target?.answer_type || 'manual', assignment_module: target?.module ? String(target.module) : (modules[0]?.id ? String(modules[0].id) : ''), options: (target?.options || [{label:'Первый вариант'},{label:'Второй вариант'}]).map((x) => x.label).join('\n'), correct_answer: Array.isArray(target?.correct_answer) ? target.correct_answer.join(',') : (target?.correct_answer ?? 'a'), points: target?.points || 100,
  }))
  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (mode === 'edit') {
        const payload = { title: form.title, code: form.code, subtitle: form.subtitle, category: form.category, level: form.level, duration_hours: Number(form.duration_hours), description: form.description, outcomes: form.outcomes.split('\n').map((x) => x.trim()).filter(Boolean) }
        if (coverFile) {
          const body = new FormData()
          Object.entries(payload).forEach(([key, value]) => body.append(key, key === 'outcomes' ? JSON.stringify(value) : String(value)))
          body.append('cover_image', coverFile)
          await api(`/courses/${course.id}/`, { method: 'PATCH', body })
        } else {
          await api(`/courses/${course.id}/`, { method: 'PATCH', body: JSON.stringify(payload) })
        }
        await onSaved('Настройки курса сохранены.')
      } else if (mode === 'module' || mode === 'edit-module') {
        const payload = { course: course.id, title: form.module_title, description: form.module_description, order: Number(form.module_order) }
        await api(mode === 'edit-module' ? `/modules/${target.id}/` : '/modules/', { method: mode === 'edit-module' ? 'PATCH' : 'POST', body: JSON.stringify(payload) })
        await onSaved(mode === 'edit-module' ? 'Модуль обновлён.' : 'Модуль добавлен в программу.')
      } else if (mode === 'lesson' || mode === 'edit-lesson') {
        if (!form.module) throw new Error('Сначала создайте модуль курса.')
        const payload = { module: Number(form.module), title: form.lesson_title, kind: form.lesson_kind, content: form.lesson_content, video_url: form.video_url, duration_minutes: Number(form.duration_minutes), order: mode === 'edit-lesson' ? target.order : ((modules.find((m) => String(m.id) === form.module)?.lessons_count || 0) + 1), is_preview: form.is_preview }
        await api(mode === 'edit-lesson' ? `/lessons/${target.id}/` : '/lessons/', { method: mode === 'edit-lesson' ? 'PATCH' : 'POST', body: JSON.stringify(payload) })
        await onSaved(mode === 'edit-lesson' ? 'Урок обновлён.' : 'Урок опубликован.')
      } else {
        const options = form.options.split('\n').filter(Boolean).map((label, index) => ({ value: String.fromCharCode(97 + index), label }))
        let correct = form.correct_answer
        if (form.answer_type === 'multiple') correct = String(correct).split(',').map((x) => x.trim()).filter(Boolean)
        if (form.answer_type === 'numeric') correct = Number(correct)
        const payload = { course: course.id, module: form.assignment_module ? Number(form.assignment_module) : null, title: form.assignment_title, description: form.assignment_description, answer_type: form.answer_type, options, correct_answer: correct, points: Number(form.points), order: target?.order || 1 }
        await api(mode === 'edit-assignment' ? `/assignments/${target.id}/` : '/assignments/', { method: mode === 'edit-assignment' ? 'PATCH' : 'POST', body: JSON.stringify(payload) })
        await onSaved(mode === 'edit-assignment' ? 'Задание обновлено.' : 'Задание добавлено в курс.')
      }
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const titles = { edit: 'Настройки курса', module: 'Новый модуль', 'edit-module': 'Редактировать модуль', lesson: 'Новый урок', 'edit-lesson': 'Редактировать урок', assignment: 'Новое задание', 'edit-assignment': 'Редактировать задание' }
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}><section className="manage-dialog" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
    <div className="dialog-heading"><div><h2>{titles[mode]}</h2><p>{course.title}</p></div><button className="modal-close icon-plain" onClick={onClose}><X size={19}/></button></div>
    <form className="dialog-form manage-form" onSubmit={submit}>
      {mode === 'edit' && <>
        <label>Название курса<input required value={form.title} onChange={(e) => update('title', e.target.value)}/></label>
        <label>Код курса<input required value={form.code} onChange={(e) => update('code', e.target.value.toUpperCase().replace(/\s/g, '-'))}/></label>
        <label>Краткое описание<input value={form.subtitle} onChange={(e) => update('subtitle', e.target.value)}/></label>
        <div className="form-two"><label>Направление<select value={form.category} onChange={(e) => update('category', e.target.value)}>{CATEGORIES.slice(1).map((x) => <option key={x}>{x}</option>)}</select></label><label>Уровень<select value={form.level} onChange={(e) => update('level', e.target.value)}><option value="beginner">Начальный</option><option value="intermediate">Средний</option><option value="advanced">Продвинутый</option></select></label></div>
        <label>Длительность, часы<input type="number" min="1" max="200" value={form.duration_hours} onChange={(e) => update('duration_hours', e.target.value)}/></label>
        <label>Описание<textarea rows="4" value={form.description} onChange={(e) => update('description', e.target.value)}/></label>
        <label>Результаты обучения<textarea rows="3" value={form.outcomes} onChange={(e) => update('outcomes', e.target.value)}/></label>
        <label className="course-image-upload"><span><ImagePlus size={16}/> Обложка курса</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setCoverFile(e.target.files?.[0] || null)}/><small>{coverFile ? coverFile.name : course.cover_image ? 'Загрузите новое фото, чтобы заменить текущую обложку.' : 'JPG, PNG или WebP · до 5 МБ'}</small></label>
      </>}
      {(mode === 'module' || mode === 'edit-module') && <><label>Название модуля<input required value={form.module_title} onChange={(e) => update('module_title', e.target.value)} placeholder="Основы темы"/></label><label>Описание<textarea rows="3" value={form.module_description} onChange={(e) => update('module_description', e.target.value)}/></label><label>Порядок<input type="number" min="1" value={form.module_order} onChange={(e) => update('module_order', e.target.value)}/></label></>}
      {(mode === 'lesson' || mode === 'edit-lesson') && <><label>Модуль<select required value={form.module} onChange={(e) => update('module', e.target.value)}><option value="">Выберите модуль</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></label><label>Название урока<input required value={form.lesson_title} onChange={(e) => update('lesson_title', e.target.value)}/></label><label>Тип<select value={form.lesson_kind} onChange={(e) => update('lesson_kind', e.target.value)}><option value="article">Текстовый урок</option><option value="video">Видеолекция</option><option value="practice">Практика</option><option value="resource">Материалы</option></select></label><label>Содержание<textarea rows="6" value={form.lesson_content} onChange={(e) => update('lesson_content', e.target.value)}/></label>{form.lesson_kind === 'video' && <label>Ссылка на видео<input type="url" value={form.video_url} onChange={(e) => update('video_url', e.target.value)}/></label>}<label>Длительность, минут<input type="number" min="1" max="240" value={form.duration_minutes} onChange={(e) => update('duration_minutes', e.target.value)}/></label><label className="check-label"><input type="checkbox" checked={form.is_preview} onChange={(e) => update('is_preview', e.target.checked)}/> Открытый урок для просмотра без записи</label></>}
      {(mode === 'assignment' || mode === 'edit-assignment') && <><label>Название задания<input required value={form.assignment_title} onChange={(e) => update('assignment_title', e.target.value)}/></label><label>Условие<textarea rows="4" value={form.assignment_description} onChange={(e) => update('assignment_description', e.target.value)}/></label><label>Модуль<select value={form.assignment_module} onChange={(e) => update('assignment_module', e.target.value)}><option value="">Без привязки к модулю</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></label><label>Тип проверки<select value={form.answer_type} onChange={(e) => update('answer_type', e.target.value)}><option value="single">Один вариант</option><option value="multiple">Несколько вариантов</option><option value="numeric">Числовой ответ</option><option value="text">Точный текст</option><option value="code">Код — проверка преподавателем</option><option value="manual">Развёрнутый ответ</option></select></label>{['single','multiple'].includes(form.answer_type) && <label>Варианты ответа<textarea rows="3" value={form.options} onChange={(e) => update('options', e.target.value)}/></label>}{['single','multiple','numeric','text'].includes(form.answer_type) && <label>Правильный ответ<input value={form.correct_answer} onChange={(e) => update('correct_answer', e.target.value)}/></label>}<label>Баллы<input type="number" min="1" max="100" value={form.points} onChange={(e) => update('points', e.target.value)}/></label></>}
      {error && <div className="alert-error">{error}</div>}
      <div className="dialog-actions"><button type="button" className="button button-secondary" onClick={onClose}>Отмена</button><button className="button button-primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'} <Check size={15}/></button></div>
    </form>
  </section></div>
}

function HtmlPlayground() {
  const [html, setHtml] = useState('<section class="card">\n  <span class="tag">МОЙ ПРОЕКТ</span>\n  <h1>Моя первая страница</h1>\n  <p>Я учусь создавать интерфейсы с помощью HTML и CSS.</p>\n  <a href="#practice">Посмотреть проект</a>\n</section>')
  const [css, setCss] = useState('.card {\n  max-width: 520px;\n  margin: 12px auto;\n  padding: 28px;\n  border-radius: 18px;\n  background: white;\n  box-shadow: 0 12px 35px rgba(30,40,80,.12);\n}\n.tag { color: #6256dc; font-size: 11px; font-weight: 800; }\nh1 { margin: 10px 0; font-size: 28px; }\na { color: #6256dc; }')
  const preview = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#f3f5fb;color:#20243a;font:16px/1.5 system-ui,sans-serif}${css}</style></head><body>${html}</body></html>`
  return <section className="playground-card"><div className="playground-heading"><div><div className="eyebrow"><span/> ИНТЕРАКТИВНЫЙ ТРЕНАЖЁР</div><h2>Пишите HTML и CSS — смотрите результат</h2><p>Изменяйте разметку и стили. Предпросмотр обновляется сразу и изолирован в sandbox.</p></div></div><div className="playground-grid playground-grid-code"><div className="playground-editors"><div className="playground-editor"><div className="playground-toolbar"><span/><span/><span/><b>index.html</b></div><textarea spellCheck="false" value={html} onChange={(event) => setHtml(event.target.value)} aria-label="HTML редактор"/></div><div className="playground-editor"><div className="playground-toolbar"><span/><span/><span/><b>style.css</b></div><textarea spellCheck="false" value={css} onChange={(event) => setCss(event.target.value)} aria-label="CSS редактор"/></div></div><div className="playground-preview"><div className="playground-preview-head"><span/> Предпросмотр</div><iframe title="Предпросмотр HTML и CSS" sandbox="" srcDoc={preview}/></div></div></section>
}

function LessonPage() {
  const { id } = useParams(); const { user } = useOutletContext(); const navigate = useNavigate()
  const [lesson, setLesson] = useState(null); const [module, setModule] = useState(null); const [course, setCourse] = useState(null); const [assignments, setAssignments] = useState([]); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  useEffect(() => { api(`/lessons/${id}/`).then(async (l) => { setLesson(l); setModule({ id: l.module, title: l.module_title, course: l.course_id }); const c = await api(`/courses/${l.course_id}/`); setCourse(c); if (user?.role === 'student' || user?.role === 'teacher') { const a = await api(`/assignments/?course=${l.course_id}&module=${l.module}`); setAssignments(listFrom(a).filter((task) => !task.lesson || Number(task.lesson) === Number(id))) } else { setAssignments([]) } }).catch((e) => setError(errorText(e))) }, [id, user?.id])
  const complete = async () => { setBusy(true); try { await api(`/lessons/${id}/complete/`, {method:'POST'}); setLesson((l) => ({...l, is_completed:true})) } catch(e) { setError(errorText(e)) } finally { setBusy(false) } }
  if (error) return <div className="alert-error">{error}</div>
  if (!lesson || !module || !course) return <LoadingState/>
  return <><button className="back-link" onClick={() => navigate(`/courses/${course.id}`)}><ArrowLeft size={15}/> {course.title}</button><div className="learning-layout"><article className="lesson-content-panel"><div className="eyebrow"><span/>{course.category} · {module.title}</div><div className="lesson-title-row"><div><h1>{lesson.title}</h1><p>{lesson.kind === 'video' ? 'Видеолекция' : lesson.kind === 'practice' ? 'Практический урок' : 'Учебный материал'} · {lesson.duration_minutes} минут</p></div>{lesson.is_completed && <span className="complete-pill"><Check size={14}/> Завершено</span>}</div>{lesson.video_url ? <div className="video-frame"><iframe src={lesson.video_url} title={lesson.title} allowFullScreen/></div> : <div className="lesson-reading-banner"><div className="reading-symbol">{lesson.kind === 'practice' ? <Code2 size={34}/> : lesson.kind === 'video' ? <Play size={34}/> : <BookOpen size={34}/>}</div><div><strong>Учебный материал</strong></div></div>}<div className="lesson-rich-text">{lesson.content.split('\n').map((line, index) => line.trim() ? <p key={index}>{line}</p> : <div key={index} className="reading-gap"/>)}</div>{course.code === 'HTML-START' && lesson.kind === 'practice' && <HtmlPlayground/>}{assignments.length > 0 && <section className="lesson-exercises"><div className="eyebrow"><span/> ЗАКРЕПЛЕНИЕ</div><h2>Практические задания</h2>{assignments.map((task) => <AssignmentCard key={task.id} task={task} user={user}/>)}</section>}<div className="lesson-footer-actions"><button className="button button-secondary" onClick={() => navigate(`/courses/${course.id}`)}><ArrowLeft size={15}/> К программе</button>{user?.role === 'student' && (course.is_enrolled ? <button className="button button-primary" disabled={busy || lesson.is_completed} onClick={complete}>{lesson.is_completed ? 'Урок завершён' : busy ? 'Сохраняем…' : 'Отметить как пройденный'} <CheckCircle2 size={16}/></button> : <button className="button button-primary" onClick={() => navigate(`/courses/${course.id}`)}>Записаться и сохранить прогресс <ArrowRight size={16}/></button>)}</div></article>{user?.role === 'student' && course.is_enrolled && <aside className="learning-side"><div className="panel"><h3>{course.title}</h3><p className="muted-text">{course.progress_percent || 0}% курса пройдено</p><div className="progress-track"><span style={{width:`${course.progress_percent || 0}%`}}/></div><button className="text-button" onClick={() => navigate(`/courses/${course.id}`)}>Открыть программу <ArrowRight size={14}/></button></div><div className="panel learning-help"><div className="help-spark"><MessageCircle size={17}/></div><h3>Есть вопрос?</h3><p>Преподаватель поможет разобраться с материалом.</p><button className="button button-secondary button-full" onClick={async () => { try { const c = await api('/conversations/', {method:'POST',body:JSON.stringify({course:course.id})}); navigate(`/messages?conversation=${c.id}`) } catch(e) { setError(errorText(e)) } }}>Написать преподавателю</button></div></aside>}</div></>
}

function AssignmentCard({ task, user }) {
  const navigate = useNavigate()
  const [answer, setAnswer] = useState(task.answer_type === 'multiple' ? [] : '')
  const [attachment, setAttachment] = useState(null)
  const [result, setResult] = useState(task.my_submission || null)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const passed = Boolean(result && (result.auto_is_correct === true || (result.grade !== null && result.grade >= 70)))
  const canRetry = Boolean(result && (result.auto_is_correct === false || (result.grade !== null && result.grade < 70)))
  const submit = async () => { setError(''); setBusy(true); try { const body = new FormData(); body.append('assignment', String(task.id)); body.append('answer', Array.isArray(answer) ? answer.join(',') : answer); if (attachment) body.append('attachment', attachment); const response = await api('/submissions/', {method:'POST', body}); setResult(response) } catch(e) { setError(errorText(e)) } finally { setBusy(false) } }
  return <div className="exercise-card"><div className="exercise-head"><div><span className="exercise-type">{task.answer_type === 'single' ? 'ТЕСТ · ОДИН ОТВЕТ' : task.answer_type === 'multiple' ? 'ТЕСТ · НЕСКОЛЬКО ОТВЕТОВ' : task.answer_type === 'code' ? 'ПРАКТИКА · КОД' : task.answer_type === 'manual' ? 'РАЗВЁРНУТЫЙ ОТВЕТ' : 'КОРОТКИЙ ОТВЕТ'}</span><h3>{task.title}</h3></div><span className="points-badge">{task.points} баллов</span></div><p>{task.description}</p>
    {result ? <div className={`submission-result ${result.grade === null ? 'pending' : passed ? 'correct' : 'incorrect'}`}>{result.grade === null ? <Clock3 size={17}/> : passed ? <CheckCircle2 size={17}/> : <CircleHelp size={17}/>}<div><strong>{result.grade === null ? 'Отправлено на проверку' : `Результат: ${result.grade} / ${task.points}`}</strong><small>{result.feedback || (result.grade === null ? 'Преподаватель проверит ваш ответ.' : 'Ответ сохранён.')} {result.attempt_number ? `Попытка №${result.attempt_number}.` : ''}</small>{result.attachment && <a className="submission-file-link" href={result.attachment} target="_blank" rel="noreferrer">Открыть прикреплённый файл</a>}{canRetry && <button className="text-button retry-button" onClick={()=>{setResult(null);setAnswer(task.answer_type==='multiple'?[]:'');setAttachment(null)}}>Попробовать ещё раз <ArrowRight size={13}/></button>}</div></div> : user.role === 'student' ? <>
      {task.answer_type === 'single' && <div className="answer-options">{(task.options || []).map((option) => <label key={option.value}><input type="radio" name={`task-${task.id}`} value={option.value} checked={answer === option.value} onChange={(e) => setAnswer(e.target.value)}/><span>{option.label}</span></label>)}</div>}
      {task.answer_type === 'multiple' && <div className="answer-options">{(task.options || []).map((option) => <label key={option.value}><input type="checkbox" checked={answer.includes(option.value)} onChange={(e) => setAnswer((v) => e.target.checked ? [...v, option.value] : v.filter((x) => x !== option.value))}/><span>{option.label}</span></label>)}</div>}
      {!['single','multiple'].includes(task.answer_type) && <textarea className="answer-textarea" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={task.answer_type === 'code' ? 'Напишите или вставьте решение…' : 'Введите ваш ответ…'} rows={4}/>}
      <label className="attachment-picker"><span><FileText size={16}/> Прикрепить файл к ответу</span><input type="file" accept=".pdf,.doc,.docx,.txt,.zip,.png,.jpg,.jpeg,.odt,.xlsx,.pptx" onChange={(e) => setAttachment(e.target.files?.[0] || null)}/>{attachment && <small>{attachment.name} · {(attachment.size / 1024 / 1024).toFixed(2)} МБ <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAttachment(null) }}>Убрать</button></small>}<small>До 15 МБ. PDF, DOCX, TXT, ZIP, изображения и офисные документы.</small></label>
      {error && <div className="alert-error">{error}</div>}<button className="button button-primary" disabled={busy || (!String(Array.isArray(answer) ? answer.join('') : answer).trim() && !attachment)} onClick={submit}>{busy ? 'Отправляем…' : 'Отправить ответ'} <ArrowRight size={15}/></button>
    </> : user?.role === 'teacher' ? <button className="button button-secondary" onClick={() => navigate(`/courses/${task.course}/assignments/${task.id}`)}>Открыть ответы студентов <ArrowRight size={15}/></button> : <div className="muted-text">Войдите как студент и запишитесь на курс, чтобы отправить решение.</div>}</div>
}

function AssignmentDetailPage() {
  const { courseId, assignmentId } = useParams()
  const { user } = useOutletContext()
  const navigate = useNavigate()
  const [assignment, setAssignment] = useState(null)
  const [course, setCourse] = useState(null)
  const [submissions, setSubmissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('pending')
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(null)
  const isTeacher = user?.role === 'teacher' && Number(course?.teacher) === Number(user.id)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const task = await api(`/assignments/${assignmentId}/`)
      const parent = await api(`/courses/${courseId || task.course}/`)
      setAssignment(task); setCourse(parent)
      if (user?.role === 'teacher' && Number(parent.teacher) === Number(user.id)) {
        setSubmissions(listFrom(await api(`/submissions/?assignment=${assignmentId}`)))
      } else {
        setSubmissions([])
      }
    } catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [assignmentId, courseId, user?.id, user?.role])
  useEffect(() => { load() }, [load])

  const grade = async (item) => {
    const draft = drafts[item.id] || {}
    setSaving(item.id); setError('')
    try {
      await api(`/submissions/${item.id}/`, { method: 'PATCH', body: JSON.stringify({ grade: Number(draft.grade ?? 80), feedback: draft.feedback ?? item.feedback ?? '' }) })
      await load()
    } catch (e) { setError(errorText(e)) } finally { setSaving(null) }
  }

  if (loading) return <LoadingState/>
  if (error && !assignment) return <><button className="back-link" onClick={() => navigate(`/courses/${courseId}`)}><ArrowLeft size={15}/> К курсу</button><div className="alert-error">{error}</div></>
  if (!assignment || !course) return <EmptyState icon={ClipboardList} title="Задание не найдено" text="Задание могло быть удалено или доступ к нему закрыт."/>

  const pending = submissions.filter((item) => item.grade === null)
  const reviewed = submissions.filter((item) => item.grade !== null)
  const visible = tab === 'pending' ? pending : submissions
  return <>
    <button className="back-link" onClick={() => navigate(`/courses/${course.id}`)}><ArrowLeft size={15}/> {course.title}</button>
    <div className={`assignment-detail-layout ${isTeacher ? 'assignment-detail-teacher' : ''}`}>
      <section className="assignment-detail-main">
        <div className="assignment-detail-breadcrumb"><span>{course.title}</span><span>/</span><span>{assignment.module_title || 'Задание курса'}</span></div>
        <div className="assignment-detail-heading"><div><span className="exercise-type">{assignment.answer_type === 'manual' || assignment.answer_type === 'code' ? 'ПРОВЕРКА ПРЕПОДАВАТЕЛЕМ' : 'АВТОПРОВЕРКА'}</span><h1>{assignment.title}</h1></div><span className="points-badge">{assignment.points} баллов</span></div>
        <div className="assignment-prompt">{assignment.description || 'Внимательно изучите условие и отправьте решение.'}</div>
        {isTeacher ? <div className="teacher-assignment-hint"><ClipboardList size={18}/><div><strong>Работы студентов — справа</strong><span>Откройте новую отправку, скачайте вложение, поставьте оценку и оставьте комментарий. Проверенные ответы останутся в истории.</span></div></div> : <>
          {user?.role === 'student' ? <AssignmentCard task={assignment} user={user}/> : <div className="muted-text">Для отправки ответа войдите как студент и запишитесь на курс.</div>}
        </>}
      </section>
      {isTeacher && <aside className="assignment-review-side">
        <div className="assignment-review-head"><div><span className="eyebrow"><span/> ПРОВЕРКА</span><h2>Ответы студентов</h2><p>{pending.length} ожидают проверки · {reviewed.length} проверено</p></div><div className="assignment-review-count">{pending.length}</div></div>
        <div className="catalog-tabs assignment-review-tabs"><button className={tab === 'pending' ? 'active' : ''} onClick={() => setTab('pending')}>Новые ({pending.length})</button><button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>Все ({submissions.length})</button></div>
        {error && <div className="alert-error">{error}</div>}
        {visible.length ? <div className="assignment-submission-list">{visible.map((item) => <article className={`assignment-submission-card ${item.grade === null ? 'is-pending' : ''}`} key={item.id}>
          <div className="assignment-submission-student"><div className="avatar avatar-small">{initials(item.student_name)}</div><div><strong>{item.student_name}</strong><small>@{item.student_username} · {fmtDateTime(item.submitted_at)}</small></div><span className={item.grade === null ? 'pending-pill' : 'reviewed-pill'}>{item.grade === null ? 'Новая' : `${item.grade}/100`}</span></div>
          <div className="assignment-submission-answer">{item.answer || 'Текстового ответа нет — студент приложил файл.'}</div>
          {item.attachment && <a className="submission-file-link" href={item.attachment} target="_blank" rel="noreferrer"><Download size={14}/> Скачать вложение</a>}
          {item.grade === null ? <div className="assignment-grade-form"><label>Оценка, 0–100<input type="number" min="0" max="100" value={drafts[item.id]?.grade ?? 80} onChange={(e) => setDrafts((old) => ({...old, [item.id]: {...old[item.id], grade:e.target.value}}))}/></label><label>Комментарий<textarea rows="3" value={drafts[item.id]?.feedback ?? ''} onChange={(e) => setDrafts((old) => ({...old, [item.id]: {...old[item.id], feedback:e.target.value}}))} placeholder="Сильные стороны и что улучшить"/></label><button className="button button-primary button-full" disabled={saving === item.id} onClick={() => grade(item)}>{saving === item.id ? 'Сохраняем…' : 'Проверить и отправить оценку'} <Check size={15}/></button></div> : <div className="assignment-reviewed-feedback"><strong>Комментарий преподавателя</strong><p>{item.feedback || 'Комментарий не добавлен.'}</p>{item.auto_is_correct !== null && <small>{item.auto_is_correct ? 'Автоматически: верно' : 'Автоматически: неверно'}</small>}</div>}
        </article>)}</div> : <EmptyState icon={CheckCircle2} title={tab === 'pending' ? 'Новых ответов нет' : 'Работ пока нет'} text={tab === 'pending' ? 'Новые отправки появятся здесь сразу после сдачи задания.' : 'Студенты ещё не отправляли решения этого задания.'}/>}
      </aside>}
    </div>
  </>
}

function getStudentTaskStatus(task) {
  const submission = task.my_submission
  if (!submission) return { key: 'new', label: 'Не сдано', description: 'Решение ещё не отправлено', icon: FileText }
  if (submission.grade === null || submission.grade === undefined) return { key: 'pending', label: 'На проверке', description: `Отправлено ${fmtDateTime(submission.submitted_at)}`, icon: Clock3 }
  if (submission.auto_is_correct === false || Number(submission.grade) < 70) return { key: 'rework', label: 'Нужна доработка', description: `Получено ${submission.grade} из ${task.points} баллов`, icon: CircleHelp }
  return { key: 'done', label: 'Зачтено', description: `Получено ${submission.grade} из ${task.points} баллов`, icon: CheckCircle2 }
}

function TasksPage() {
  const { user } = useOutletContext()
  const navigate = useNavigate()
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [courseFilter, setCourseFilter] = useState('all')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setTasks(listFrom(await api('/assignments/'))) }
    catch (e) { setError(errorText(e)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const stats = tasks.reduce((acc, task) => {
    const status = getStudentTaskStatus(task).key
    acc.total += 1
    if (status === 'new') acc.new += 1
    if (status === 'pending') acc.pending += 1
    if (status === 'done') acc.done += 1
    if (status === 'rework') acc.rework += 1
    return acc
  }, { total: 0, new: 0, pending: 0, done: 0, rework: 0 })

  const courses = [...new Map(tasks.map((task) => [String(task.course), { id: task.course, title: task.course_title || 'Курс' }])).values()]
  const visible = tasks.filter((task) => {
    const status = getStudentTaskStatus(task).key
    const matchesFilter = filter === 'all' || (filter === 'new' && status === 'new') || (filter === 'pending' && status === 'pending') || (filter === 'checked' && (status === 'done' || status === 'rework')) || (filter === 'rework' && status === 'rework')
    const matchesCourse = courseFilter === 'all' || String(task.course) === String(courseFilter)
    const haystack = `${task.title} ${task.course_title || ''} ${task.module_title || ''}`.toLocaleLowerCase('ru')
    return matchesFilter && matchesCourse && haystack.includes(query.trim().toLocaleLowerCase('ru'))
  })
  const groups = [...visible.reduce((map, task) => {
    const key = String(task.course)
    if (!map.has(key)) map.set(key, { id: task.course, title: task.course_title || 'Курс', tasks: [] })
    map.get(key).tasks.push(task)
    return map
  }, new Map()).values()]
  const filters = [
    ['all', 'Все задания', stats.total],
    ['new', 'Не сданы', stats.new],
    ['pending', 'На проверке', stats.pending],
    ['checked', 'Проверены', stats.done + stats.rework],
    ['rework', 'На доработку', stats.rework],
  ]

  return <>
    <PageHeading title="Мои задания" description="Все задания из курсов, на которые вы записаны. Откройте задание, чтобы отправить решение или посмотреть отзыв преподавателя."/>
    <div className="student-task-stats">
      <div className="student-task-stat"><span>ВСЕГО ЗАДАНИЙ</span><strong>{stats.total}</strong><small>в ваших курсах</small></div>
      <div className="student-task-stat is-new"><span>ОЖИДАЮТ РЕШЕНИЯ</span><strong>{stats.new}</strong><small>ещё не отправлено</small></div>
      <div className="student-task-stat is-pending"><span>НА ПРОВЕРКЕ</span><strong>{stats.pending}</strong><small>ждут преподавателя</small></div>
      <div className="student-task-stat is-done"><span>ЗАЧТЕНО</span><strong>{stats.done}</strong><small>успешно выполнено</small></div>
    </div>
    <div className="student-task-toolbar">
      <label className="student-task-search"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти задание или курс"/></label>
      <label className="student-task-course-filter"><BookOpen size={16}/><select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}><option value="all">Все мои курсы</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select><ChevronDown size={14}/></label>
    </div>
    <div className="student-task-filters" role="tablist" aria-label="Фильтр заданий">
      {filters.map(([key, label, count]) => <button type="button" key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}<span>{count}</span></button>)}
      <small>{visible.length} из {stats.total}</small>
    </div>
    {error && <div className="alert-error">{error}</div>}
    {loading ? <LoadingState/> : groups.length ? <div className="student-task-groups">{groups.map((group) => <section className="student-task-course" key={group.id}>
      <button type="button" className="student-task-course-head" onClick={() => navigate(`/courses/${group.id}`)}><span className="student-task-course-icon"><BookOpen size={18}/></span><span className="student-task-course-copy"><strong>{group.title}</strong><small>{group.tasks.length} {group.tasks.length === 1 ? 'задание' : group.tasks.length < 5 ? 'задания' : 'заданий'} в выбранном списке</small></span><span className="student-task-course-open">К курсу <ArrowRight size={14}/></span></button>
      <div className="student-task-list">{group.tasks.map((task) => {
        const status = getStudentTaskStatus(task)
        const StatusIcon = status.icon
        return <button type="button" className="student-task-row" key={task.id} onClick={() => navigate(`/courses/${task.course}/assignments/${task.id}`)}>
          <span className={`student-task-kind ${task.answer_type === 'code' ? 'code' : ['single','multiple','numeric','text'].includes(task.answer_type) ? 'quiz' : 'written'}`}>{task.answer_type === 'code' ? <Code2 size={18}/> : ['single','multiple','numeric','text'].includes(task.answer_type) ? <CheckCircle2 size={18}/> : <FileText size={18}/>}</span>
          <span className="student-task-main"><strong>{task.title}</strong><small>{task.module_title || 'Задание курса'} · {task.answer_type === 'manual' ? 'Развёрнутый ответ' : task.answer_type === 'code' ? 'Практика с кодом' : 'Автопроверка'} · {task.points} баллов{task.due_date ? ` · до ${fmtDate(task.due_date)}` : ''}</small><em>{status.description}</em></span>
          <span className={`student-task-status status-${status.key}`}><StatusIcon size={14}/>{status.label}</span>
          <ArrowRight className="student-task-arrow" size={17}/>
        </button>
      })}</div>
    </section>)}</div> : <EmptyState icon={ClipboardList} title="Подходящих заданий нет" text={query || courseFilter !== 'all' || filter !== 'all' ? 'Измените поиск или фильтр, чтобы увидеть другие задания.' : 'Запишитесь на курс в каталоге, и его задания появятся здесь.'} action={<button className="button button-secondary" onClick={() => { setFilter('all'); setCourseFilter('all'); setQuery('') }}>Сбросить фильтры</button>}/>}
  </>
}

function CourseReviews({ courseId, user, isEnrolled, onRequireAuth }) {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [rating, setRating] = useState(5)
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const items = listFrom(await api(`/reviews/?course=${courseId}`))
      setReviews(items)
      const mine = items.find((item) => item.is_mine)
      if (mine) { setRating(mine.rating); setBody(mine.body) }
      else { setRating(5); setBody('') }
    } catch (e) { setError(errorText(e)) }
    finally { setLoading(false) }
  }, [courseId, user?.id])
  useEffect(() => { load() }, [load])

  const mine = reviews.find((item) => item.is_mine)
  const average = reviews.length ? reviews.reduce((sum, item) => sum + Number(item.rating), 0) / reviews.length : 0
  const canReview = user?.role === 'student' && isEnrolled
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      const payload = { course: Number(courseId), rating: Number(rating), body: body.trim() }
      if (mine) await api(`/reviews/${mine.id}/`, { method: 'PATCH', body: JSON.stringify(payload) })
      else await api('/reviews/', { method: 'POST', body: JSON.stringify(payload) })
      setEditing(false); setNotice('Спасибо! Ваш отзыв сохранён.'); await load()
    } catch (e) { setError(errorText(e)) }
    finally { setSaving(false) }
  }
  const remove = async () => {
    if (!mine || !window.confirm('Удалить ваш отзыв?')) return
    try { await api(`/reviews/${mine.id}/`, { method: 'DELETE' }); setNotice('Отзыв удалён.'); setBody(''); setRating(5); await load() }
    catch (e) { setError(errorText(e)) }
  }

  return <section className="course-reviews-section">
    <div className="course-reviews-heading"><div><span className="eyebrow"><span/> МНЕНИЯ СЛУШАТЕЛЕЙ</span><h2>Отзывы о курсе</h2><p>Впечатления тех, кто уже проходит эту программу.</p></div><div className="course-rating-summary"><strong>{reviews.length ? average.toFixed(1) : '—'}</strong><span className="review-stars" aria-label={`Средняя оценка ${average.toFixed(1)} из 5`}>{[1,2,3,4,5].map((n) => <Star key={n} size={15} className={n <= Math.round(average) ? 'is-filled' : ''}/>)}</span><small>{reviews.length} {reviews.length === 1 ? 'отзыв' : reviews.length > 1 && reviews.length < 5 ? 'отзыва' : 'отзывов'}</small></div></div>
    {notice && <div className="alert-success"><CheckCircle2 size={15}/>{notice}</div>}
    {error && <div className="alert-error">{error}</div>}
    {!loading && canReview && (!mine || editing) ? <form className="course-review-form" onSubmit={submit}>
      <div className="course-review-form-title"><strong>{mine ? 'Изменить свой отзыв' : 'Поделитесь впечатлением'}</strong><span>Отзыв могут оставить слушатели, записанные на курс.</span></div>
      <div className="course-review-rating"><span>Ваша оценка</span><div role="radiogroup" aria-label="Оценка курса">{[1,2,3,4,5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} из 5`} onClick={() => setRating(n)}><Star size={23} className={n <= rating ? 'is-filled' : ''}/></button>)}</div></div>
      <label className="course-review-comment"><span>Ваш отзыв</span><textarea rows="4" minLength="10" maxLength="2500" required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Что вам понравилось в курсе? Насколько полезны уроки и задания?"/><small>{body.length}/2500 символов · минимум 10</small></label>
      <div className="course-review-form-actions"><button className="button button-primary" disabled={saving || body.trim().length < 10}>{saving ? 'Сохраняем…' : mine ? 'Сохранить изменения' : 'Опубликовать отзыв'} <Send size={14}/></button>{mine && <button type="button" className="button button-secondary" onClick={() => { setEditing(false); setRating(mine.rating); setBody(mine.body) }}>Отмена</button>}</div>
    </form> : mine ? <div className="course-review-own"><span>Вы уже оставили отзыв на этот курс.</span><div><button className="text-button" onClick={() => setEditing(true)}>Редактировать</button><button className="text-button review-delete" onClick={remove}>Удалить</button></div></div> : user?.role === 'student' && !isEnrolled ? <div className="course-review-gate"><LockKeyhole size={17}/><span>Чтобы оставить отзыв, сначала запишитесь на курс.</span></div> : !user ? <div className="course-review-gate"><MessageCircle size={17}/><span>Войдите и запишитесь на курс, чтобы поделиться впечатлением.</span><button className="text-button" onClick={onRequireAuth}>Войти</button></div> : null}
    {loading ? <LoadingState/> : reviews.length ? <div className="course-review-list">{reviews.map((item) => <article className="course-review-card" key={item.id}><div className="course-review-author"><span className="avatar avatar-small">{initials(item.student_name)}</span><div><strong>{item.student_name}</strong><small>{fmtDate(item.created_at)}</small></div><span className="course-review-stars">{[1,2,3,4,5].map((n) => <Star key={n} size={13} className={n <= item.rating ? 'is-filled' : ''}/>)}</span></div><p>{item.body}</p></article>)}</div> : !loading && <EmptyState icon={MessageCircle} title="Пока нет отзывов" text="Станьте первым слушателем, который поделится впечатлением об этом курсе."/>}
  </section>
}

function MyLearningPage() {
  const navigate = useNavigate(); const [courses, setCourses] = useState([]); const [loading, setLoading] = useState(true)
  useEffect(() => { api('/courses/?mine=1').then((r) => setCourses(listFrom(r))).catch(() => {}).finally(() => setLoading(false)) }, [])
  return <><PageHeading eyebrow="ВАША ТРАЕКТОРИЯ" title="Моё обучение" description="Все программы, на которые вы записались. Продолжайте с последнего пройденного шага." action={<button className="button button-secondary" onClick={() => navigate('/catalog')}>Найти новый курс <Compass size={15}/></button>}/>{loading ? <LoadingState/> : courses.length ? <><div className="learning-summary"><div><span>АКТИВНЫЕ КУРСЫ</span><strong>{courses.length}</strong></div><div><span>УРОКИ В ПУТИ</span><strong>{courses.reduce((sum,c) => sum + (c.lessons_count || 0),0)}</strong></div><div><span>СРЕДНИЙ ПРОГРЕСС</span><strong>{Math.round(courses.reduce((sum,c) => sum + (c.progress_percent || 0),0) / courses.length)}%</strong></div></div><div className="course-grid">{courses.map((c) => <CourseCard key={c.id} course={c} onOpen={(x) => navigate(`/courses/${x.id}`)}/>)}</div></> : <EmptyState icon={BookMarked} title="Вы ещё не записались на курс" text="Откройте каталог и выберите направление, которое хотите освоить." action={<button className="button button-primary" onClick={() => navigate('/catalog')}>Перейти в каталог <ArrowRight size={15}/></button>}/>}</>
}

function MessagesPage() {
  const { user } = useOutletContext(); const [conversations, setConversations] = useState([]); const [selected, setSelected] = useState(null); const [messages, setMessages] = useState([]); const [draft, setDraft] = useState(''); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const navigate = useNavigate()
  const paramsConversation = new URLSearchParams(location.search).get('conversation')
  const loadConversations = useCallback(async () => { try { const list = listFrom(await api('/conversations/')); setConversations(list); if (paramsConversation) { const found = list.find((c) => String(c.id) === String(paramsConversation)); if (found) setSelected(found.id); } else if (!selected && list.length) setSelected(list[0].id) } catch(e) { setError(errorText(e)) } finally { setLoading(false) } }, [paramsConversation])
  useEffect(() => { loadConversations() }, [loadConversations])
  const loadMessages = useCallback(async () => { if (!selected) return; try { const list = await api(`/conversations/${selected}/messages/`); setMessages(listFrom(list)); } catch(e) { setError(errorText(e)) } }, [selected])
  useEffect(() => { loadMessages(); if (!selected) return undefined; const timer = setInterval(loadMessages, 4500); return () => clearInterval(timer) }, [loadMessages, selected])
  const send = async (e) => { e.preventDefault(); if (!draft.trim() || !selected) return; try { const body = draft.trim(); setDraft(''); const msg = await api(`/conversations/${selected}/messages/`, {method:'POST',body:JSON.stringify({body})}); setMessages((old) => [...old,msg]); loadConversations() } catch(e) { setError(errorText(e)) } }
  const active = conversations.find((c) => c.id === selected)
  return <><PageHeading eyebrow="ОБЩЕНИЕ И ПОДДЕРЖКА" title="Сообщения" description="Обсуждайте материалы, задавайте вопросы и получайте помощь преподавателя."/><div className="messenger-layout"><aside className="conversation-list"><div className="conversation-list-head"><strong>Диалоги</strong><span>{conversations.length}</span></div>{loading ? <LoadingState/> : conversations.map((c) => { const other = user.role === 'student' ? c.teacher_name : c.student_name; return <button key={c.id} className={`conversation-item ${selected === c.id ? 'active' : ''}`} onClick={() => { setSelected(c.id); navigate(`/messages?conversation=${c.id}`, {replace:true}) }}><div className="avatar">{initials(other)}</div><div className="conversation-copy"><strong>{other}</strong><small>{c.course_title}</small><p>{c.last_message?.body || 'Начните диалог'}</p></div>{c.unread_count > 0 && <i className="unread-dot"/>}</button> })}{!loading && !conversations.length && <EmptyState icon={MessageCircle} title="Пока нет диалогов" text={user.role === 'student' ? 'Откройте курс и нажмите «Задать вопрос автору».' : 'Студенты смогут написать вам из карточки курса.'}/>}</aside><section className="chat-panel">{active ? <><div className="chat-head"><div className="avatar">{initials(user.role === 'student' ? active.teacher_name : active.student_name)}</div><div><strong>{user.role === 'student' ? active.teacher_name : active.student_name}</strong><small>{active.course_title}</small></div><span className="chat-online"><i/> личный диалог</span></div><div className="chat-messages">{messages.map((m) => <div className={`message-row ${m.sender === user.id ? 'own' : ''}`} key={m.id}><div className="message-bubble"><p>{m.body}</p><time>{fmtDateTime(m.created_at)}</time></div></div>)}{!messages.length && <EmptyState icon={MessageCircle} title="Начните разговор" text="Напишите первый вопрос по материалам курса."/>}</div><form className="chat-composer" onSubmit={send}><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Напишите сообщение…"/><button className="button button-primary" disabled={!draft.trim()}><Send size={16}/><span>Отправить</span></button></form></> : <div className="chat-empty"><div className="chat-empty-icon"><MessageCircle size={30}/></div><h3>Нет выбранного диалога</h3><p>Выберите диалог из списка или откройте курс, чтобы написать преподавателю.</p></div>}</section></div>{error && <div className="alert-error">{error}</div>}</>
}

function MyCoursesPage() {
  const { user } = useOutletContext()
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [coverFile, setCoverFile] = useState(null)
  const navigate = useNavigate()
  const isTeacher = user.role === 'teacher'
  const [form, setForm] = useState({ title: '', code: '', subtitle: '', category: 'Веб-разработка', level: 'beginner', duration_hours: 12, description: '', outcomes: '' })
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const query = user.role === 'admin' ? '' : '?mine=1'
      setCourses(listFrom(await api(`/courses/${query}`)))
    } catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [user.role])
  useEffect(() => { load() }, [load])
  const createCourse = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const payload = { ...form, duration_hours: Number(form.duration_hours), outcomes: form.outcomes.split('\n').map((x) => x.trim()).filter(Boolean) }
      let body = JSON.stringify(payload)
      if (coverFile) {
        body = new FormData()
        Object.entries(payload).forEach(([key, value]) => body.append(key, key === 'outcomes' ? JSON.stringify(value) : String(value)))
        body.append('cover_image', coverFile)
      }
      const created = await api('/courses/', { method: 'POST', body })
      setCreateOpen(false)
      navigate(`/courses/${created.id}`)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const updateForm = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  return <>
    <PageHeading title={user.role === 'student' ? 'Мои курсы' : user.role === 'teacher' ? 'Курсы, которые я веду' : 'Все курсы'} description={user.role === 'student' ? 'Курсы, на которые вы записались. Продолжайте обучение с того места, где остановились.' : user.role === 'teacher' ? 'Управляйте своими образовательными программами, содержанием и заданиями.' : 'Просматривайте опубликованные программы платформы.'} action={isTeacher ? <button className="button button-primary" onClick={() => setCreateOpen(true)}><Plus size={17}/> Создать курс</button> : null}/>
    {error && <div className="alert-error">{error}</div>}
    {loading ? <LoadingState/> : courses.length ? <div className="course-grid">{courses.map((course) => <CourseCard key={course.id} course={course} onOpen={(item) => navigate(`/courses/${item.id}`)}/>)}</div> : <EmptyState icon={BookOpen} title={user.role === 'student' ? 'Вы пока не записаны на курсы' : user.role === 'admin' ? 'Курсов пока нет' : 'У вас пока нет курсов'} text={user.role === 'student' ? 'Откройте каталог, выберите программу и запишитесь бесплатно.' : user.role === 'admin' ? 'Опубликованные программы появятся здесь. Вы можете открыть курс и удалить его при необходимости.' : 'Создайте первый курс, добавьте модули, уроки и практические задания.'} action={user.role === 'student' ? <button className="button button-primary" onClick={() => navigate('/')}>Открыть каталог <ArrowRight size={15}/></button> : isTeacher ? <button className="button button-primary" onClick={() => setCreateOpen(true)}><Plus size={15}/> Создать первый курс</button> : null}/>}
    {createOpen && <div className="modal-backdrop" onMouseDown={() => setCreateOpen(false)}><section className="manage-dialog" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}><div className="dialog-heading"><div><h2>Создать курс</h2><p>Новая образовательная программа</p></div><button className="modal-close icon-plain" onClick={() => setCreateOpen(false)}><X size={19}/></button></div><form className="dialog-form manage-form" onSubmit={createCourse}>
      <label>Название курса<input required value={form.title} onChange={(e) => updateForm('title', e.target.value)} placeholder="Например, Основы JavaScript"/></label>
      <label>Код курса<input required value={form.code} onChange={(e) => updateForm('code', e.target.value.toUpperCase().replace(/\\s/g, '-'))} placeholder="JS-START"/></label>
      <label>Краткое описание<input value={form.subtitle} onChange={(e) => updateForm('subtitle', e.target.value)}/></label>
      <div className="form-two"><label>Направление<select value={form.category} onChange={(e) => updateForm('category', e.target.value)}>{CATEGORIES.slice(1).map((x) => <option key={x}>{x}</option>)}</select></label><label>Уровень<select value={form.level} onChange={(e) => updateForm('level', e.target.value)}><option value="beginner">Начальный</option><option value="intermediate">Средний</option><option value="advanced">Продвинутый</option></select></label></div>
      <label>Длительность, часов<input type="number" min="1" max="200" value={form.duration_hours} onChange={(e) => updateForm('duration_hours', e.target.value)}/></label>
      <label>Описание<textarea rows="4" value={form.description} onChange={(e) => updateForm('description', e.target.value)}/></label>
      <label>Результаты обучения<textarea rows="3" value={form.outcomes} onChange={(e) => updateForm('outcomes', e.target.value)} placeholder="Каждый результат с новой строки"/></label>
      <label className="course-image-upload"><span><ImagePlus size={16}/> Фотография курса</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setCoverFile(e.target.files?.[0] || null)}/><small>{coverFile ? coverFile.name : 'JPG, PNG или WebP · до 5 МБ. Если не загружать, останется тематическая обложка.'}</small></label>
      <div className="dialog-actions"><button type="button" className="button button-secondary" onClick={() => setCreateOpen(false)}>Отмена</button><button className="button button-primary" disabled={busy}>{busy ? 'Создаём…' : 'Создать курс'} <ArrowRight size={15}/></button></div>
    </form></section></div>}
  </>
}

function StudioPage() {
  const { user } = useOutletContext()
  const [courses, setCourses] = useState([])
  const [selected, setSelected] = useState('')
  const [modules, setModules] = useState([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [courseForm, setCourseForm] = useState({ title:'', code:'', subtitle:'', description:'', category:'Веб-разработка', level:'beginner', duration_hours:12, accent:'violet', outcomes:'Практический навык\nИтоговый проект' })
  const [moduleForm, setModuleForm] = useState({ title:'', description:'', order:1, id:'' })
  const [lessonForm, setLessonForm] = useState({ title:'', kind:'article', content:'', video_url:'', duration_minutes:8, order:1, is_preview:false })
  const [assignmentForm, setAssignmentForm] = useState({ title:'', description:'', answer_type:'manual', options:'Первый вариант\nВторой вариант', correct_answer:'a', points:100, order:1, module_id:'', lesson_id:'' })

  const load = useCallback(async () => {
    try {
      const response = await api(user.role === 'teacher' ? '/courses/?mine=1' : '/courses/')
      setCourses(listFrom(response))
    } catch (e) { setError(errorText(e)) }
  }, [user.role])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!selected) { setModules([]); return }
    api(`/modules/?course=${selected}`).then((r) => setModules(listFrom(r))).catch(() => setModules([]))
  }, [selected])

  const createCourse = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const created = await api('/courses/', { method:'POST', body:JSON.stringify({ ...courseForm, duration_hours:Number(courseForm.duration_hours), outcomes:courseForm.outcomes.split('\n').map((x) => x.trim()).filter(Boolean) }) })
      setSelected(String(created.id))
      setNotice('Курс создан. Теперь добавьте модули, уроки и практику.')
      await load()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  const createModule = async (event) => {
    event.preventDefault(); setError('')
    try {
      const created = await api('/modules/', { method:'POST', body:JSON.stringify({ title:moduleForm.title, description:moduleForm.description, course:Number(selected), order:Number(moduleForm.order) }) })
      setModules((old) => [...old, created].sort((a,b) => a.order - b.order))
      setNotice(`Модуль «${created.title}» добавлен.`)
      setModuleForm((old) => ({ ...old, id:String(created.id), title:'', description:'', order:Number(old.order) + 1 }))
    } catch (e) { setError(errorText(e)) }
  }

  const createLesson = async (event) => {
    event.preventDefault(); setError('')
    if (!moduleForm.id) return setError('Сначала создайте или выберите модуль.')
    try {
      await api('/lessons/', { method:'POST', body:JSON.stringify({ ...lessonForm, module:Number(moduleForm.id), duration_minutes:Number(lessonForm.duration_minutes), order:Number(lessonForm.order) }) })
      setNotice('Урок опубликован.')
      setLessonForm((old) => ({ ...old, title:'', content:'', video_url:'', order:Number(old.order) + 1 }))
      const updated = await api(`/modules/?course=${selected}`)
      setModules(listFrom(updated))
    } catch (e) { setError(errorText(e)) }
  }

  const createAssignment = async (event) => {
    event.preventDefault(); setError('')
    if (!selected) return
    try {
      const options = assignmentForm.options.split('\n').filter(Boolean).map((label, index) => ({ value:String.fromCharCode(97 + index), label }))
      let correct = assignmentForm.correct_answer
      if (assignmentForm.answer_type === 'multiple') correct = String(correct).split(',').map((x) => x.trim()).filter(Boolean)
      if (assignmentForm.answer_type === 'numeric') correct = Number(correct)
      await api('/assignments/', { method:'POST', body:JSON.stringify({ course:Number(selected), module:assignmentForm.module_id ? Number(assignmentForm.module_id) : null, lesson:assignmentForm.lesson_id ? Number(assignmentForm.lesson_id) : null, title:assignmentForm.title, description:assignmentForm.description, answer_type:assignmentForm.answer_type, options, correct_answer:correct, points:Number(assignmentForm.points), order:Number(assignmentForm.order) }) })
      setNotice('Задание добавлено в курс.')
      setAssignmentForm((old) => ({ ...old, title:'', description:'', lesson_id:'', order:Number(old.order) + 1 }))
    } catch (e) { setError(errorText(e)) }
  }

  return (
    <>
      <PageHeading eyebrow="ИНСТРУМЕНТЫ ПРЕПОДАВАТЕЛЯ" title="Студия автора" description="Создавайте курсы, выстраивайте учебную программу и добавляйте практические задания."/>
      <div className="studio-grid">
        <section className="panel studio-create-panel">
          <div className="panel-heading"><div><div className="eyebrow"><span/> НОВАЯ ПРОГРАММА</div><h2>Создать курс</h2></div><div className="panel-heading-icon"><Plus size={18}/></div></div>
          <form className="studio-form" onSubmit={createCourse}>
            <label>Название курса<input value={courseForm.title} onChange={(e) => setCourseForm({...courseForm,title:e.target.value})} required placeholder="Например, JavaScript: от основ к проекту"/></label>
            <label>Короткое описание<input value={courseForm.subtitle} onChange={(e) => setCourseForm({...courseForm,subtitle:e.target.value})} placeholder="Что получит студент после курса"/></label>
            <div className="form-two">
              <label>Код курса<input value={courseForm.code} onChange={(e) => setCourseForm({...courseForm,code:e.target.value.toUpperCase().replace(/\s/g,'-')})} required placeholder="JS-START"/></label>
              <label>Направление<select value={courseForm.category} onChange={(e) => setCourseForm({...courseForm,category:e.target.value})}>{CATEGORIES.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
            </div>
            <div className="form-two">
              <label>Уровень<select value={courseForm.level} onChange={(e) => setCourseForm({...courseForm,level:e.target.value})}><option value="beginner">Начальный</option><option value="intermediate">Средний</option><option value="advanced">Продвинутый</option></select></label>
              <label>Длительность, часы<input type="number" min="1" max="200" value={courseForm.duration_hours} onChange={(e) => setCourseForm({...courseForm,duration_hours:e.target.value})}/></label>
            </div>
            <label>Описание<textarea rows="4" value={courseForm.description} onChange={(e) => setCourseForm({...courseForm,description:e.target.value})} placeholder="Опишите содержание и пользу программы…"/></label>
            <label>Результаты обучения <small>Каждый результат — с новой строки</small><textarea rows="3" value={courseForm.outcomes} onChange={(e) => setCourseForm({...courseForm,outcomes:e.target.value})}/></label>
            <button className="button button-primary" disabled={busy}>{busy ? 'Создаём…' : 'Создать курс'} <ArrowRight size={15}/></button>
          </form>
        </section>

        <section className="panel studio-builder-panel">
          <div className="eyebrow"><span/> КОНСТРУКТОР ПРОГРАММЫ</div><h2>Наполнить курс</h2>
          <p className="muted-text">Выберите курс, затем добавляйте тематические модули, уроки и проверочные задания.</p>
          <label>Выберите курс<select value={selected} onChange={(e) => { setSelected(e.target.value); setModuleForm((old) => ({...old,id:''})); setAssignmentForm((old) => ({...old,module_id:'',lesson_id:''})) }}><option value="">Выберите созданный курс</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
          {selected && (
            <div className="builder-steps">
              <form onSubmit={createModule} className="builder-step">
                <div className="builder-step-num">01</div><div><strong>Добавить модуль</strong><small>Разделяет курс на тематические части</small></div>
                <label>Название модуля<input required value={moduleForm.title} onChange={(e) => setModuleForm({...moduleForm,title:e.target.value})} placeholder="Например, Введение"/></label>
                <label>Описание<input value={moduleForm.description} onChange={(e) => setModuleForm({...moduleForm,description:e.target.value})} placeholder="Кратко о разделе"/></label>
                <label>Порядок<input type="number" min="1" value={moduleForm.order} onChange={(e) => setModuleForm({...moduleForm,order:e.target.value})}/></label>
                <button className="button button-secondary" type="submit">Добавить модуль <Plus size={14}/></button>
              </form>

              <form onSubmit={createLesson} className="builder-step">
                <div className="builder-step-num">02</div><div><strong>Добавить урок</strong><small>Урок будет добавлен в выбранный модуль</small></div>
                <label>Модуль<select required value={moduleForm.id || ''} onChange={(e) => setModuleForm({...moduleForm,id:e.target.value})}><option value="">Выберите созданный модуль</option>{modules.map((module) => <option key={module.id} value={module.id}>Модуль {module.order}: {module.title}</option>)}</select></label>
                <label>Название урока<input required value={lessonForm.title} onChange={(e) => setLessonForm({...lessonForm,title:e.target.value})} placeholder="Название урока"/></label>
                <label>Тип урока<select value={lessonForm.kind} onChange={(e) => setLessonForm({...lessonForm,kind:e.target.value})}><option value="article">Текстовый урок</option><option value="video">Видеолекция</option><option value="practice">Практика</option><option value="resource">Материалы</option></select></label>
                <label>Содержание<textarea rows="3" value={lessonForm.content} onChange={(e) => setLessonForm({...lessonForm,content:e.target.value})} placeholder="Текст учебного материала"/></label>
                {lessonForm.kind === 'video' && <label>Ссылка на видео<input type="url" value={lessonForm.video_url} onChange={(e) => setLessonForm({...lessonForm,video_url:e.target.value})} placeholder="https://www.youtube.com/embed/..."/></label>}
                <label>Длительность, минут<input type="number" min="1" max="240" value={lessonForm.duration_minutes} onChange={(e) => setLessonForm({...lessonForm,duration_minutes:e.target.value})}/></label>
                <label className="check-label"><input type="checkbox" checked={lessonForm.is_preview} onChange={(e) => setLessonForm({...lessonForm,is_preview:e.target.checked})}/> Открытый ознакомительный урок</label>
                <button className="button button-secondary" type="submit">Опубликовать урок <Plus size={14}/></button>
              </form>

              <form onSubmit={createAssignment} className="builder-step">
                <div className="builder-step-num">03</div><div><strong>Добавить задание</strong><small>Автопроверка тестов или проверка преподавателем</small></div>
                <label>Модуль<select value={assignmentForm.module_id} onChange={(e) => setAssignmentForm({...assignmentForm,module_id:e.target.value,lesson_id:''})}><option value="">Без привязки к модулю</option>{modules.map((module) => <option key={module.id} value={module.id}>Модуль {module.order}: {module.title}</option>)}</select></label>
                {assignmentForm.module_id && <label>Урок<select value={assignmentForm.lesson_id} onChange={(e) => setAssignmentForm({...assignmentForm,lesson_id:e.target.value})}><option value="">Весь модуль</option>{(modules.find((m) => String(m.id) === String(assignmentForm.module_id))?.lessons || []).map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>}
                <label>Название<input required value={assignmentForm.title} onChange={(e) => setAssignmentForm({...assignmentForm,title:e.target.value})} placeholder="Например, Проверьте знания"/></label>
                <label>Условие<textarea rows="3" value={assignmentForm.description} onChange={(e) => setAssignmentForm({...assignmentForm,description:e.target.value})} placeholder="Что нужно сделать студенту?"/></label>
                <label>Тип проверки<select value={assignmentForm.answer_type} onChange={(e) => setAssignmentForm({...assignmentForm,answer_type:e.target.value})}><option value="single">Один вариант — автопроверка</option><option value="multiple">Несколько вариантов — автопроверка</option><option value="numeric">Числовой ответ</option><option value="text">Точный текст</option><option value="code">Задача с кодом — вручную</option><option value="manual">Развёрнутый ответ — вручную</option></select></label>
                {['single','multiple'].includes(assignmentForm.answer_type) && <label>Варианты ответа <small>Каждый вариант — с новой строки. Значения будут a, b, c…</small><textarea rows="3" value={assignmentForm.options} onChange={(e) => setAssignmentForm({...assignmentForm,options:e.target.value})}/></label>}
                {['single','multiple','numeric','text'].includes(assignmentForm.answer_type) && <label>Правильный ответ<input value={assignmentForm.correct_answer} onChange={(e) => setAssignmentForm({...assignmentForm,correct_answer:e.target.value})} placeholder={assignmentForm.answer_type === 'multiple' ? 'a,b' : assignmentForm.answer_type === 'numeric' ? '42' : 'a'}/><small>{assignmentForm.answer_type === 'multiple' ? 'Укажите значения через запятую, например a,c.' : 'Для теста используйте значение варианта: a, b, c.'}</small></label>}
                <label>Баллы за задание<input type="number" min="1" max="100" value={assignmentForm.points} onChange={(e) => setAssignmentForm({...assignmentForm,points:e.target.value})}/></label>
                <button className="button button-secondary" type="submit">Добавить задание <Plus size={14}/></button>
              </form>
            </div>
          )}
        </section>
      </div>
      {notice && <div className="alert-success"><CheckCircle2 size={16}/>{notice}</div>}
      {error && <div className="alert-error">{error}</div>}
      <section className="panel studio-course-list">
        <div className="panel-heading"><div><div className="eyebrow"><span/> ВАШИ ПРОГРАММЫ</div><h2>Опубликованные курсы</h2></div><span className="muted-label">{courses.length} курсов</span></div>
        {courses.map((course) => <div className="studio-course-row" key={course.id}><div className={`mini-icon cover-${course.accent}`}><BookOpen size={17}/></div><div><strong>{course.title}</strong><small>{course.code} · {course.category} · {course.enrolled_count || 0} слушателей</small></div><button className="text-button" onClick={() => navigate(`/courses/${course.id}`)}>Открыть <ArrowRight size={14}/></button></div>)}
      </section>
    </>
  )
}

function ReviewPage() {
  const navigate = useNavigate()
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expandedCourses, setExpandedCourses] = useState({})
  const [expandedModules, setExpandedModules] = useState({})
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setCourses(listFrom(await api('/submissions/history/'))) }
    catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  const totals = courses.reduce((acc, course) => ({
    pending: acc.pending + course.pending_count,
    reviewed: acc.reviewed + course.reviewed_count,
    total: acc.total + course.total_count,
  }), { pending: 0, reviewed: 0, total: 0 })
  const toggle = (setter, key) => setter((old) => ({ ...old, [key]: !old[key] }))
  const AssignmentLink = ({ item, course }) => <button className="history-assignment-row" onClick={() => navigate(`/courses/${course.id}/assignments/${item.id}`)}><div className="history-assignment-copy"><strong>{item.title}</strong><small>{item.total_count} отправок · {item.reviewed_count} проверено</small></div><span className={`history-pending-badge ${item.pending_count ? 'has-pending' : ''}`}>{item.pending_count} новых</span><ArrowRight size={15}/></button>
  return <><PageHeading eyebrow="ПРЕПОДАВАТЕЛЬСКАЯ" title="История работ" description="Сводка отправок по каждому курсу, модулю и заданию. Откройте задание, чтобы проверить новые ответы."/><div className="learning-summary"><div><span>НОВЫЕ ОТВЕТЫ</span><strong>{totals.pending}</strong></div><div><span>ПРОВЕРЕНО</span><strong>{totals.reviewed}</strong></div><div><span>ВСЕГО ОТПРАВОК</span><strong>{totals.total}</strong></div></div>{error && <div className="alert-error">{error}</div>}{loading ? <LoadingState/> : courses.length ? <div className="submission-history-tree">{courses.map((course) => <section className="history-course-card" key={course.id}>
    <button className="history-course-head" onClick={() => toggle(setExpandedCourses, course.id)}><div className="history-course-icon"><BookOpen size={19}/></div><div className="history-course-title"><strong>{course.title}</strong><small>{course.total_count} отправок · {course.reviewed_count} проверено</small></div><span className={`history-pending-badge ${course.pending_count ? 'has-pending' : ''}`}>{course.pending_count} новых</span>{expandedCourses[course.id] ? <ChevronDown size={18}/> : <ArrowRight size={17}/>}</button>
    {expandedCourses[course.id] && <div className="history-course-content">{course.modules.map((module) => <div className="history-module" key={module.id}><button className="history-module-head" onClick={() => toggle(setExpandedModules, module.id)}><div><strong>{module.title}</strong><small>{module.total_count} отправок</small></div><span className={`history-pending-badge ${module.pending_count ? 'has-pending' : ''}`}>{module.pending_count} новых</span>{expandedModules[module.id] ? <ChevronDown size={16}/> : <ArrowRight size={15}/>}</button>{expandedModules[module.id] && <div className="history-module-assignments">{module.assignments.map((item) => <AssignmentLink item={item} course={course} key={item.id}/>)}</div>}</div>)}{course.unassigned.map((item) => <AssignmentLink item={item} course={course} key={item.id}/>)}{!course.modules.length && !course.unassigned.length && <p className="muted-text">В курсе пока нет заданий с отправками.</p>}</div>}
  </section>)}</div> : <EmptyState icon={ClipboardList} title="Пока нет отправленных работ" text="Когда студенты начнут сдавать задания, сводка появится здесь."/>}</>
}

function TeacherProfilePage() {
  const { user, onProfileUpdated } = useOutletContext()
  const [form, setForm] = useState({ headline: user.headline || '', position: user.position || '', academic_title: user.academic_title || '', bio: user.bio || '', credentials: (user.credentials || []).join('\n'), achievements: (user.achievements || []).join('\n' ) })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const updated = await api('/auth/me/', { method: 'PATCH', body: JSON.stringify({
        headline: form.headline,
        position: form.position,
        academic_title: form.academic_title,
        bio: form.bio,
        credentials: form.credentials.split('\n').map((x) => x.trim()).filter(Boolean),
        achievements: form.achievements.split('\n').map((x) => x.trim()).filter(Boolean),
      }) })
      onProfileUpdated?.(updated); setNotice('Профиль преподавателя сохранён. Данные появятся в карточках ваших курсов.')
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <><PageHeading title="Профиль преподавателя" description="Заполните профессиональную информацию — студенты увидят её в каталоге и на страницах ваших курсов."/><form className="teacher-profile-editor panel" onSubmit={save}>
    <div className="teacher-profile-editor-intro"><div className="instructor-avatar">{initials(nameOf(user))}</div><div><h2>{nameOf(user)}</h2><p>Публичная карточка преподавателя</p></div></div>
    <div className="form-two"><label>Профессиональный статус<input value={form.headline} onChange={(e) => update('headline', e.target.value)} placeholder="Например, Full-stack разработчик · 8 лет опыта"/></label><label>Должность<input value={form.position} onChange={(e) => update('position', e.target.value)} placeholder="Например, Доцент кафедры информатики"/></label></div>
    <label>Учёное звание или степень<input value={form.academic_title} onChange={(e) => update('academic_title', e.target.value)} placeholder="Например, кандидат технических наук"/></label>
    <label>О преподавателе<textarea rows="4" value={form.bio} onChange={(e) => update('bio', e.target.value)} placeholder="Опишите опыт, специализацию и подход к обучению."/></label>
    <label>Образование и квалификации <small>Каждый пункт с новой строки</small><textarea rows="4" value={form.credentials} onChange={(e) => update('credentials', e.target.value)} placeholder="Магистр прикладной информатики, НИУ ВШЭ&#10;Сертификация по облачной разработке"/></label>
    <label>Достижения <small>Каждое достижение с новой строки</small><textarea rows="4" value={form.achievements} onChange={(e) => update('achievements', e.target.value)} placeholder="Автор 3 учебных программ&#10;Ментор 40+ начинающих разработчиков"/></label>
    {error && <div className="alert-error">{error}</div>}{notice && <div className="alert-success"><CheckCircle2 size={16}/>{notice}</div>}
    <div className="dialog-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить профиль'} <Check size={15}/></button></div>
  </form></>
}

function UsersPage() {
  const [users,setUsers]=useState([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [form,setForm]=useState({username:'',first_name:'',last_name:'',email:'',role:'student',password:'student12345'});const [creating,setCreating]=useState(false)
  const load=useCallback(async()=>{try{setUsers(listFrom(await api('/users/')))}catch(e){setError(errorText(e))}finally{setLoading(false)}},[]);useEffect(()=>{load()},[load])
  const create=async(e)=>{e.preventDefault();setCreating(true);setError('');try{await api('/users/',{method:'POST',body:JSON.stringify(form)});setForm({username:'',first_name:'',last_name:'',email:'',role:'student',password:'student12345'});await load()}catch(e){setError(errorText(e))}finally{setCreating(false)}}
  const updateRole=async(u,role)=>{try{await api(`/users/${u.id}/`,{method:'PATCH',body:JSON.stringify({role})});await load()}catch(e){setError(errorText(e))}}
  const toggle=async(u)=>{try{await api(`/users/${u.id}/`,{method:'PATCH',body:JSON.stringify({is_active:!u.is_active})});await load()}catch(e){setError(errorText(e))}}
  return <><PageHeading eyebrow="АДМИНИСТРИРОВАНИЕ" title="Участники платформы" description="Управляйте аккаунтами студентов, преподавателей и администраторов."/><div className="users-grid"><section className="panel"><div className="eyebrow"><span/> НОВЫЙ УЧАСТНИК</div><h2>Создать аккаунт</h2><form className="studio-form" onSubmit={create}><label>Логин<input required value={form.username} onChange={(e)=>setForm({...form,username:e.target.value})}/></label><div className="form-two"><label>Имя<input value={form.first_name} onChange={(e)=>setForm({...form,first_name:e.target.value})}/></label><label>Фамилия<input value={form.last_name} onChange={(e)=>setForm({...form,last_name:e.target.value})}/></label></div><label>Email<input type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})}/></label><label>Роль<select value={form.role} onChange={(e)=>setForm({...form,role:e.target.value})}><option value="student">Студент</option><option value="teacher">Преподаватель</option><option value="admin">Администратор</option></select></label><label>Временный пароль<input required value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})}/></label><button className="button button-primary" disabled={creating}>{creating?'Создаём…':'Добавить пользователя'} <Plus size={15}/></button></form></section><section className="panel"><div className="panel-heading"><div><div className="eyebrow"><span/> СПИСОК</div><h2>Все пользователи</h2></div><span className="muted-label">{users.length} аккаунтов</span></div>{loading?<LoadingState/>:users.map(u=><div className="user-admin-row" key={u.id}><div className="avatar">{initials(nameOf(u))}</div><div className="user-admin-copy"><strong>{nameOf(u)}</strong><small>@{u.username} · {u.email}</small></div><select value={u.role} onChange={(e)=>updateRole(u,e.target.value)}><option value="student">Студент</option><option value="teacher">Преподаватель</option><option value="admin">Админ</option></select><button className={`status-toggle ${u.is_active?'active':''}`} title={u.is_active?'Отключить':'Включить'} onClick={()=>toggle(u)}>{u.is_active?'Активен':'Отключён'}</button></div>)}</section></div>{error&&<div className="alert-error">{error}</div>}</>
}

function CertificatesPage() {
  const [certs,setCerts]=useState([]);const [loading,setLoading]=useState(true)
  useEffect(()=>{api('/certificates/').then(r=>setCerts(listFrom(r))).catch(()=>{}).finally(()=>setLoading(false))},[])
  return <><PageHeading eyebrow="ВАШИ ДОСТИЖЕНИЯ" title="Сертификаты" description="Подтверждения завершённых программ обучения сохраняются в вашем профиле."/>{loading?<LoadingState/>:certs.length?<div className="certificate-grid">{certs.map(c=><div className="certificate-card" key={c.id}><div className="certificate-pattern">✦</div><div className="certificate-mark"><GraduationCap size={25}/></div><span>LEVORA · СЕРТИФИКАТ</span><h2>{c.course_title}</h2><p>Настоящим подтверждается успешное завершение образовательной программы.</p><strong>{c.student_name}</strong><small>Выдан {fmtDate(c.issued_at)}</small><code>{String(c.code).slice(0,18).toUpperCase()}</code></div>)}</div>:<EmptyState icon={Award} title="Сертификатов пока нет" text="Завершите все уроки и успешно выполните задания курса. После этого в карточке курса можно запросить сертификат."/>}</>
}

function LoadingState() { return <div className="loading-state"><span className="spinner"/><span>Загружаем данные…</span></div> }
function EmptyState({ icon: Icon = BookOpen, title, text, action }) { return <div className="empty-state"><div className="empty-icon"><Icon size={23}/></div><strong>{title}</strong><p>{text}</p>{action}</div> }

function App() {
  const [user,setUser]=useState(null);const [checking,setChecking]=useState(true);const [theme,setTheme]=useState(()=>localStorage.getItem('oc_theme')||'light');const navigate=useNavigate()
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('oc_theme',theme)},[theme])
  useEffect(()=>{let alive=true;if(!hasToken()){setChecking(false);return()=>{alive=false}}api('/auth/me/').then((data)=>alive&&setUser(data)).catch(()=>{clearTokens();alive&&setUser(null)}).finally(()=>alive&&setChecking(false));return()=>{alive=false}},[])
  const logout=()=>{clearTokens();setUser(null);navigate('/',{replace:true})}
  const onAuth=(data)=>{setUser(data)}
  const onProfileUpdated=(data)=>{setUser(data)}
  const toggleTheme=()=>setTheme((t)=>t==='dark'?'light':'dark')
  if(checking)return <div className="boot-screen"><div className="brand-symbol"><GraduationCap size={25}/></div><span>Загрузка…</span></div>
  return <Routes>
    <Route path="/login" element={<Navigate to="/" replace/>}/>
    <Route element={<Shell user={user} theme={theme} toggleTheme={toggleTheme} onLogout={logout} onAuth={onAuth} onProfileUpdated={onProfileUpdated}/> }>
      <Route index element={<CatalogPage/>}/>
      <Route path="catalog" element={<CatalogPage/>}/>
      <Route path="courses/:id" element={<CoursePage/>}/>
      <Route path="learn/:id" element={<LessonPage/>}/>
      <Route element={<AuthenticatedOutlet user={user} />}>
        <Route path="my-courses" element={<MyCoursesPage/>}/>
        <Route path="teacher-profile" element={user?.role==='teacher'?<TeacherProfilePage/>:<Navigate to="/" replace/>}/>
        <Route path="courses/:courseId/assignments/:assignmentId" element={(user?.role==='teacher'||user?.role==='student')?<AssignmentDetailPage/>:<Navigate to="/" replace/>}/>
        <Route path="my-learning" element={<Navigate to="/my-courses" replace/>}/>
        <Route path="tasks" element={user?.role === 'student' ? <TasksPage/> : <Navigate to="/" replace/>}/>
        <Route path="messages" element={(user?.role==='student'||user?.role==='teacher')?<MessagesPage/>:<Navigate to="/" replace/>}/>
        <Route path="review" element={user?.role==='teacher'?<ReviewPage/>:<Navigate to="/" replace/>}/>
        <Route path="users" element={user?.role==='admin'?<UsersPage/>:<Navigate to="/" replace/>}/>
        <Route path="certificates" element={<CertificatesPage/>}/>
        <Route path="studio" element={<Navigate to="/my-courses" replace/>}/>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>
}
export default App
