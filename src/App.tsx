import { useEffect, useState } from 'react'
import {
  Calculator, GraduationCap, CalendarDays, BookOpen,
  Menu, X, Plus, Trash2, Target, TrendingUp, CheckCircle2,
  PanelLeftClose, PanelLeftOpen
} from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { FirebaseAnalytics } from '@capacitor-firebase/analytics'
import './App.css'

type Task = { id: number; subject: string; time: string; done: boolean }
type Exam = { id: number; subject: string; date: string }

const getNotificationId = (value: string) => {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) & 0x7fffffff) || 1
}

async function syncNotifications(tasks: Task[], exams: Exam[]) {
  if (!Capacitor.isNativePlatform()) return

  try {
    let permission = await LocalNotifications.checkPermissions()

    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions()
    }

    if (permission.display !== 'granted') {
      console.warn('Notification permission not granted')
      return
    }

    await LocalNotifications.createChannel({
      id: 'study-reminders',
      name: 'Study and Exam Reminders',
      description: 'Daily study and exam reminders',
      importance: 4,
      vibration: true,
    })

    const pending = await LocalNotifications.getPending()

    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map(n => ({ id: n.id })),
      })
    }

    const notifications: any[] = []

    tasks.forEach(task => {
      if (task.done || !/^\d{2}:\d{2}$/.test(task.time)) return

      const [hour, minute] = task.time.split(':').map(Number)
      if (hour > 23 || minute > 59) return

      notifications.push({
        id: getNotificationId(`study-${task.id}`),
        title: 'Study time! 📚',
        body: `Time to study: ${task.subject}`,
        channelId: 'study-reminders',
        schedule: {
          on: { hour, minute },
          repeats: true,
          allowWhileIdle: true,
        },
      })
    })

    exams.forEach(exam => {
      const examDay = new Date(`${exam.date}T09:00:00`)
      if (Number.isNaN(examDay.getTime())) return

      const previousDay = new Date(examDay)
      previousDay.setDate(previousDay.getDate() - 1)

      const now = new Date()

      if (previousDay.getTime() > now.getTime()) {
        notifications.push({
          id: getNotificationId(`exam-before-${exam.id}`),
          title: 'Exam tomorrow! 📝',
          body: `${exam.subject} exam is tomorrow. Start your revision!`,
          channelId: 'study-reminders',
          schedule: { at: previousDay, allowWhileIdle: true },
        })
      }

      if (examDay.getTime() > now.getTime()) {
        notifications.push({
          id: getNotificationId(`exam-day-${exam.id}`),
          title: 'Exam day! 🎓',
          body: `Your ${exam.subject} exam is today. All the best!`,
          channelId: 'study-reminders',
          schedule: { at: examDay, allowWhileIdle: true },
        })
      }
    })

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications })
    }

    console.log(`${notifications.length} reminders scheduled`)
  } catch (error) {
    console.error('Notification setup failed:', error)
  }
}

function App() {
  useEffect(() => {
    const trackAppOpen = async () => {
      if (!Capacitor.isNativePlatform()) return

      try {
        await FirebaseAnalytics.logEvent({
          name: 'app_opened',
          params: {
            platform: Capacitor.getPlatform(),
          },
        })
      } catch (error) {
        console.warn('Firebase Analytics error:', error)
      }
    }

    void trackAppOpen()
  }, [])
  const [active, setActive] = useState('Dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [cgpa, setCgpa] = useState('')
  const [percentage, setPercentage] = useState('')
  const [totalMarks, setTotalMarks] = useState('')
  const [attendance, setAttendance] = useState({ attended: '', total: '', target: '75' })
  const [tasks, setTasks] = useState<Task[]>(() => JSON.parse(localStorage.getItem('suh-tasks') || '[]'))
  const [exams, setExams] = useState<Exam[]>(() => JSON.parse(localStorage.getItem('suh-exams') || '[]'))
  const [subject, setSubject] = useState('')
  const [taskTime, setTaskTime] = useState('')
  const [examSubject, setExamSubject] = useState('')
  const [examDate, setExamDate] = useState('')

  useEffect(() => {
    localStorage.setItem('suh-tasks', JSON.stringify(tasks))
  }, [tasks])

  useEffect(() => {
    localStorage.setItem('suh-exams', JSON.stringify(exams))
  }, [exams])

  useEffect(() => {
    void syncNotifications(tasks, exams)
  }, [tasks, exams])

  const nav = [
    { name: 'Dashboard', icon: GraduationCap },
    { name: 'CGPA Calculator', icon: Calculator },
    { name: 'Percentage Calculator', icon: TrendingUp },
    { name: 'Attendance Calculator', icon: Target },
    { name: 'Study Timetable', icon: BookOpen },
    { name: 'Exam Countdown', icon: CalendarDays },
  ]

  const attendedCount = Number(attendance.attended)
  const totalCount = Number(attendance.total)
  const targetValue = Number(attendance.target)

  const attendanceValid =
    attendance.attended !== '' &&
    attendance.total !== '' &&
    attendance.target !== '' &&
    Number.isFinite(attendedCount) &&
    Number.isFinite(totalCount) &&
    Number.isFinite(targetValue) &&
    totalCount > 0 &&
    attendedCount >= 0 &&
    attendedCount <= totalCount &&
    targetValue > 0 &&
    targetValue <= 100

  const attendanceValue = attendanceValid
    ? (attendedCount / totalCount) * 100
    : 0

  const needed = !attendanceValid || attendanceValue >= targetValue
    ? 0
    : targetValue === 100
      ? -1
      : Math.ceil((targetValue * totalCount - attendedCount * 100) / (100 - targetValue))

  const go = (name: string) => {
    setActive(name)
    setMenuOpen(false)
  }

  const card = (title: string, value: string, icon: React.ReactNode, color: string) => (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>{icon}</div>
      <p>{title}</p>
      <h2>{value}</h2>
    </div>
  )

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className={`sidebar ${menuOpen ? 'show' : ''}`}>
        <div className="brand">
          <div className="brand-icon"><GraduationCap /></div>
          <span>Mini<span className="brand-accent">Resources</span></span>
          <button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X /></button>
        </div>

        <p className="nav-label">MENU</p>

        {nav.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.name}
              onClick={() => go(item.name)}
              className={`nav-link ${active === item.name ? 'selected' : ''}`}
              title={item.name}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </button>
          )
        })}

        <div className="sidebar-bottom">
          <div className="help-icon"><BookOpen /></div>
          <strong>Keep learning!</strong>
          <p>Small steps every day lead to big results.</p>
        </div>
      </aside>

      {menuOpen && <div className="overlay" onClick={() => setMenuOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button
            className="desktop-toggle"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
            title={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>

          <button
            className="mobile-menu"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <X /> : <Menu />}
          </button>

          <div className="breadcrumb-wrap">
            <span className="breadcrumb">Mini Resources</span>
            <span className="breadcrumb-muted"> / {active}</span>
          </div>

          <div className="top-right">
            <span className="date-label">
              {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
            <div className="avatar">M</div>
          </div>
        </header>

        <div className="page-content">
          {active === 'Dashboard' && <>
            <div className="welcome">
              <div>
                <p className="eyebrow">YOUR STUDENT WORKSPACE</p>
                <h1>Make your study life <span>simpler.</span></h1>
                <p>Everything you need to stay organized, focused, and ahead.</p>
              </div>
              <div className="welcome-art"><GraduationCap size={90} /></div>
            </div>

            <div className="section-heading">
              <div>
                <h2>Your productivity overview</h2>
                <p>Quick snapshot of your study tools</p>
              </div>
            </div>

            <div className="stats-grid">
              {card('Study tasks', String(tasks.length), <BookOpen />, 'purple')}
              {card('Completed tasks', String(tasks.filter(t => t.done).length), <CheckCircle2 />, 'green')}
              {card('Upcoming exams', String(exams.length), <CalendarDays />, 'orange')}
              {card('Attendance', `${attendanceValue.toFixed(1)}%`, <Target />, 'blue')}
            </div>

            <div className="section-heading tools-heading">
              <div>
                <h2>Student tools</h2>
                <p>Choose a tool to get started</p>
              </div>
            </div>

            <div className="tools-grid">
              {nav.slice(1).filter(item => item.name !== 'Study Timetable').map(item => {
                const Icon = item.icon
                return (
                  <button className="tool-card" key={item.name} onClick={() => go(item.name)}>
                    <div className="tool-icon"><Icon size={23} /></div>
                    <h3>{item.name}</h3>
                    <p>Open calculator and manage your details</p>
                    <span className="tool-arrow">Explore tool →</span>
                  </button>
                )
              })}
            </div>

            <div className="bottom-grid">
              <div className="panel">
                <h3>My study tasks</h3>
                <p className="muted">Your upcoming study tasks</p>
                {tasks.slice(0, 4).length ? tasks.slice(0, 4).map(t => (
                  <div className="mini-row" key={t.id} onClick={() => go("Study Timetable")} role="button" tabIndex={0}>
                    <span className={t.done ? 'done-dot' : 'task-dot'} />
                    {t.subject}
                    <small>{t.time}</small>
                  </div>
                )) : <p className="empty">No tasks yet. Add your first study task.</p>}
                <button className="text-button" onClick={() => go('Study Timetable')}>View all tasks →</button>
              </div>

              <div className="panel">
                <h3>Upcoming exams</h3>
                <p className="muted">Keep track of your exam dates</p>
                {exams.length ? exams.slice(0, 4).map(e => (
                  <div className="mini-row" key={e.id}>
                    <CalendarDays size={16} />
                    {e.subject}
                    <small>{e.date}</small>
                  </div>
                )) : <p className="empty">No exams added yet.</p>}
                <button className="text-button" onClick={() => go('Exam Countdown')}>Manage exams →</button>
              </div>
            </div>
          </>}

          {active === 'CGPA Calculator' && (
            <section className="calculator-panel">
              <div className="page-title-icon"><Calculator /></div>
              <h1>CGPA Calculator</h1>
              <p className="muted">Convert your CGPA into an approximate percentage.</p>
              <label>Enter your CGPA (out of 10)</label>
              <input type="number" min="0" max="10" step="0.01" value={cgpa} onChange={e => setCgpa(e.target.value)} placeholder="e.g. 8.5" />
              <div className="result-box">
                <span>Approximate percentage</span>
                <h2>{cgpa !== '' && Number(cgpa) >= 0 && Number(cgpa) <= 10 ? `${(Number(cgpa) * 9.5).toFixed(2)}%` : '—'}</h2>
                <small>Using CGPA × 9.5 formula. Check your university's official conversion rule.</small>
              </div>
            </section>
          )}

          {active === 'Percentage Calculator' && (
            <section className="calculator-panel">
              <div className="page-title-icon"><TrendingUp /></div>
              <h1>Percentage Calculator</h1>
              <p className="muted">Calculate your marks percentage.</p>
              <label>Marks obtained</label>
              <input type="number" min="0" value={percentage} onChange={e => setPercentage(e.target.value)} placeholder="e.g. 425" />
              <label>Total marks</label>
              <input type="number" min="1" value={totalMarks} onChange={e => setTotalMarks(e.target.value)} placeholder="e.g. 500" />
              <div className="result-box">
                <span>Your percentage</span>
                <h2>{percentage !== '' && totalMarks !== '' && Number(totalMarks) > 0 ? `${(Number(percentage) / Number(totalMarks) * 100).toFixed(2)}%` : 'Enter marks above'}</h2>
              </div>
            </section>
          )}

          {active === 'Attendance Calculator' && (
            <section className="calculator-panel">
              <div className="page-title-icon"><Target /></div>
              <h1>Attendance Calculator</h1>
              <p className="muted">Know your current attendance and classes needed.</p>
              <label>Classes attended</label>
              <input type="number" min="0" max={attendance.total || undefined} value={attendance.attended} onChange={e => setAttendance({ ...attendance, attended: e.target.value })} placeholder="e.g. 35" />
              <label>Total classes held</label>
              <input type="number" min="1" value={attendance.total} onChange={e => setAttendance({ ...attendance, total: e.target.value })} placeholder="e.g. 40" />
              <label>Target attendance (%)</label>
              <input type="number" min="1" max="100" value={attendance.target} onChange={e => setAttendance({ ...attendance, target: e.target.value })} placeholder="e.g. 75" />
              <div className="result-box">
                <span>Current attendance</span>
                <h2>{attendanceValid ? `${attendanceValue.toFixed(2)}%` : '—'}</h2>
                <small>
                  {!attendanceValid
                    ? 'Please enter valid values. Attended classes cannot exceed total classes, and target must be 1–100%.'
                    : needed === 0
                      ? 'You have reached your target attendance!'
                      : needed === -1
                        ? 'To reach 100%, you must attend every future class. A missed class makes 100% unattainable.'
                        : `Attend ${needed} more consecutive classes to reach your target.`}
                </small>
              </div>
            </section>
          )}

          {active === 'Study Timetable' && <>
            <div className="page-heading">
              <h1>Study Timetable</h1>
              <p>Plan your day, one task at a time.</p>
            </div>

            <div className="panel form-panel">
              <h3>Add a study task</h3>
              <div className="form-row">
                <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject or task name" />
                <input type="time" value={taskTime} onChange={e => setTaskTime(e.target.value)} />
              </div>
              <button className="primary-button" onClick={() => {
                if (subject.trim()) {
                  setTasks([...tasks, { id: Date.now(), subject: subject.trim(), time: taskTime || 'Anytime', done: false }])
                  setSubject('')
                  setTaskTime('')
                }
              }}>
                <Plus size={17} /> Add task
              </button>
              <small className="muted">A daily reminder will be set when you choose a time.</small>
            </div>

            <div className="panel list-panel">
              <h3>Pending tasks ({tasks.filter(t => !t.done).length})</h3>
              {tasks.filter(t => !t.done).length ? tasks.filter(t => !t.done).map(t => (
                <div className="task-row" key={t.id}>
                  <input type="checkbox" checked={t.done} onChange={() => setTasks(tasks.map(x => x.id === t.id ? { ...x, done: !x.done } : x))} />
                  <span>{t.subject}</span>
                  <small>{t.time}</small>
                  <button className="icon-button" onClick={() => setTasks(tasks.filter(x => x.id !== t.id))} aria-label="Delete task"><Trash2 size={17} /></button>
                </div>
              )) : <p className="empty">All caught up! No pending tasks.</p>}

              <div className="completed-heading">
                <h3>Completed tasks ({tasks.filter(t => t.done).length})</h3>
              </div>
              {tasks.filter(t => t.done).length ? tasks.filter(t => t.done).map(t => (
                <div className="task-row completed-task" key={t.id}>
                  <input type="checkbox" checked={t.done} onChange={() => setTasks(tasks.map(x => x.id === t.id ? { ...x, done: !x.done } : x))} />
                  <span className="struck">{t.subject}</span>
                  <small>{t.time}</small>
                  <button className="icon-button" onClick={() => setTasks(tasks.filter(x => x.id !== t.id))} aria-label="Delete task"><Trash2 size={17} /></button>
                </div>
              )) : <p className="empty">Completed tasks will appear here.</p>}
            </div>
          </>}

          {active === 'Exam Countdown' && <>
            <div className="page-heading">
              <h1>Exam Countdown</h1>
              <p>Stay prepared. Your exams, all in one place.</p>
            </div>

            <div className="panel form-panel">
              <h3>Add an exam</h3>
              <div className="form-row">
                <input value={examSubject} onChange={e => setExamSubject(e.target.value)} placeholder="Exam or subject name" />
                <input type="date" value={examDate} onChange={e => setExamDate(e.target.value)} />
              </div>
              <button className="primary-button" onClick={() => {
                if (examSubject.trim() && examDate) {
                  setExams([...exams, { id: Date.now(), subject: examSubject.trim(), date: examDate }])
                  setExamSubject('')
                  setExamDate('')
                }
              }}>
                <Plus size={17} /> Add exam
              </button>
              <small className="muted">Exam reminders: 9:00 AM, one day before and on exam day.</small>
            </div>

            <div className="exam-grid">
              {exams.map(e => {
                const days = Math.ceil((new Date(e.date).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000)
                return (
                  <div className="exam-card" key={e.id}>
                    <CalendarDays />
                    <h3>{e.subject}</h3>
                    <div className="count-number">{days < 0 ? 'Past' : days}</div>
                    <p>{days < 0 ? 'Exam date passed' : days === 0 ? 'Exam is today!' : 'days remaining'}</p>
                    <small>{e.date}</small>
                    <button className="icon-button" onClick={() => setExams(exams.filter(x => x.id !== e.id))}><Trash2 size={17} /></button>
                  </div>
                )
              })}
            </div>
          </>}

          <footer>A little space for your big goals <span>Mini Resources</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App




