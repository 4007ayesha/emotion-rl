import { useState, useRef, useEffect } from 'react'
import { api } from './api.js'

const EMOTION_CFG = {
  joy:         { bg: '#1a2e1a', accent: '#4ade80', text: '#86efac' },
  calm:        { bg: '#1a2433', accent: '#60a5fa', text: '#93c5fd' },
  neutral:     { bg: '#1e1e22', accent: '#a1a1aa', text: '#d4d4d8' },
  fear:        { bg: '#2a1f2e', accent: '#c084fc', text: '#d8b4fe' },
  sadness:     { bg: '#1a2030', accent: '#818cf8', text: '#a5b4fc' },
  frustration: { bg: '#2e2010', accent: '#fb923c', text: '#fdba74' },
  anger:       { bg: '#2e1515', accent: '#f87171', text: '#fca5a5' },
}

const TASK_INFO = {
  easy:   { label: 'Easy',   icon: '◎', desc: 'AI classifies customer emotion' },
  medium: { label: 'Medium', icon: '◑', desc: 'AI responds to improve emotion' },
  hard:   { label: 'Hard',   icon: '●', desc: 'AI de-escalates across 5 turns' },
}

const HARD_SCRIPT = [
  "This is taking forever. I'm getting really annoyed.",
  "I already told your colleague the same thing twice!",
  "Why can't anyone at this company just fix the problem?",
  "I've been a customer for 5 years and this is how I'm treated?",
  "Fine. I want a full refund and I'm never coming back.",
]

const valenceColor = (v) => v >= 0.6 ? '#4ade80' : v >= 0.35 ? '#fb923c' : '#f87171'
const valenceLabel = (v) => v >= 0.8 ? 'Excellent' : v >= 0.6 ? 'Good' : v >= 0.4 ? 'Neutral' : v >= 0.2 ? 'Poor' : 'Critical'

function EmotionBadge({ emotion, small = false }) {
  if (!emotion) return null
  const cfg = EMOTION_CFG[emotion.dominant] || EMOTION_CFG.neutral
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:5,
      background: cfg.bg, border:`1px solid ${cfg.accent}44`,
      borderRadius:20, padding: small ? '2px 8px' : '5px 11px' }}>
      <span style={{ width: small?6:8, height: small?6:8, borderRadius:'50%',
        background:cfg.accent, display:'inline-block', flexShrink:0 }} />
      <span style={{ fontSize: small?11:12, color:cfg.text, fontWeight:500 }}>{emotion.dominant}</span>
      <span style={{ fontSize: small?10:11, color:cfg.accent, opacity:0.7 }}>
        {Math.round((emotion.confidence || emotion.score || 0)*100)}%
      </span>
    </span>
  )
}

function ValenceBar({ value }) {
  const pct = Math.round(Math.max(0, Math.min(1, value||0)) * 100)
  const col = valenceColor(value||0)
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
        <span style={{ fontSize:11, color:'#52525b' }}>Emotional valence</span>
        <span style={{ fontSize:11, color:col, fontWeight:500 }}>{valenceLabel(value||0)} — {pct}%</span>
      </div>
      <div style={{ height:5, background:'#27272a', borderRadius:3, overflow:'hidden' }}>
        <div style={{ width:`${pct}%`, height:'100%', background:col, borderRadius:3, transition:'width 0.6s ease' }} />
      </div>
    </div>
  )
}

function TrajChart({ history }) {
  if (!history || history.length === 0) return null
  return (
    <div style={{ display:'flex', alignItems:'flex-end', gap:3, height:36 }}>
      {history.map((v, i) => (
        <div key={i} style={{ flex:1, minWidth:8,
          height:`${Math.max(8, Math.round(v*100))}%`,
          background: valenceColor(v),
          borderRadius:'2px 2px 0 0', transition:'height 0.4s ease' }}
          title={`Turn ${i}: ${v.toFixed(2)}`} />
      ))}
    </div>
  )
}

function ScoreCards({ totalReward, stepCount, sessionId }) {
  return (
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
      {[
        { label:'Total reward', value:(totalReward>=0?'+':'')+totalReward.toFixed(3), color: totalReward>=0?'#4ade80':'#f87171' },
        { label:'Normalized',   value:Math.min(1, Math.max(0, totalReward)).toFixed(3), color:'#60a5fa' },
        { label:'Steps',        value:String(stepCount),                               color:'#a1a1aa' },
        { label:'Session',      value:(sessionId||'——').slice(0,6),                    color:'#52525b', mono:true },
      ].map(({ label, value, color, mono }) => (
        <div key={label} style={{ background:'#0f0f11', borderRadius:7, padding:'8px 10px', border:'1px solid #27272a' }}>
          <div style={{ fontSize:10, color:'#52525b', marginBottom:3 }}>{label}</div>
          <div style={{ fontSize:15, fontWeight:600, color, fontFamily: mono?'monospace':'inherit' }}>{value}</div>
        </div>
      ))}
    </div>
  )
}

function ArchivePanel({ onClose }) {
  const [sessions, setSessions] = useState([])
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState(null)

  useEffect(() => {
    api.sessions().then(r => setSessions(r.sessions || [])).catch(() => {})
  }, [])

  const loadSession = async (id) => {
    setSelected(id)
    const d = await api.session(id).catch(() => null)
    setDetail(d)
  }

  return (
    <div style={{ position:'absolute', inset:0, background:'#18181b', zIndex:50,
      display:'flex', flexDirection:'column', borderRadius:0 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between',
        padding:'12px 16px', borderBottom:'1px solid #27272a' }}>
        <div>
          <span style={{ fontWeight:600, fontSize:14 }}>Soul Archive</span>
          <span style={{ fontSize:11, color:'#52525b', marginLeft:10 }}>All past sessions stored on disk</span>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#71717a', fontSize:22, cursor:'pointer', lineHeight:1 }}>×</button>
      </div>
      <div style={{ display:'flex', flex:1, overflow:'hidden' }}>
        <div style={{ width:180, borderRight:'1px solid #27272a', overflowY:'auto', padding:8 }}>
          {sessions.length === 0 && <p style={{ fontSize:11, color:'#52525b', padding:'8px 4px' }}>No sessions yet.</p>}
          {sessions.map(s => (
            <div key={s.session_id} onClick={() => loadSession(s.session_id)}
              style={{ padding:'8px 10px', borderRadius:6, marginBottom:4, cursor:'pointer',
                background: selected===s.session_id ? '#27272a' : 'transparent' }}>
              <div style={{ fontSize:12, fontWeight:500, color:'#e8e6e0', fontFamily:'monospace' }}>{s.session_id}</div>
              <div style={{ fontSize:11, color:'#71717a', marginTop:2 }}>
                {s.total_turns} turns · {s.total_reward>=0?'+':''}{s.total_reward.toFixed(3)}
              </div>
            </div>
          ))}
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:14 }}>
          {!detail && <p style={{ fontSize:12, color:'#52525b' }}>Select a session to inspect it.</p>}
          {detail && <>
            <p style={{ fontSize:11, color:'#71717a', marginBottom:12 }}>
              Session <code style={{ color:'#a1a1aa' }}>{detail.session_id}</code> · {detail.total_turns} turns · reward {detail.total_reward}
            </p>
            {detail.turns.map((t, i) => (
              <div key={i} style={{ border:'1px solid #27272a', borderRadius:8, padding:11, marginBottom:8 }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                  <span style={{ fontSize:11, fontWeight:500, color:'#a1a1aa' }}>Turn {t.turn} · {t.task_id}</span>
                  <span style={{ fontSize:11, color: t.reward>=0?'#4ade80':'#f87171', fontWeight:600 }}>
                    {t.reward>=0?'+':''}{t.reward}
                  </span>
                </div>
                <p style={{ fontSize:11, color:'#71717a', marginBottom:3 }}>Customer: {t.user_message}</p>
                <p style={{ fontSize:11, color:'#a1a1aa', marginBottom:8 }}>AI: {t.ai_response}</p>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <EmotionBadge emotion={t.emotion_before} small />
                  <span style={{ color:'#52525b', fontSize:12 }}>→</span>
                  <EmotionBadge emotion={t.emotion_after} small />
                  <span style={{ fontSize:10, color:'#52525b', marginLeft:4, fontStyle:'italic' }}>
                    delta {t.emotion_delta>=0?'+':''}{t.emotion_delta}
                  </span>
                </div>
              </div>
            ))}
          </>}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [taskId, setTaskId]           = useState('medium')
  const [messages, setMessages]       = useState([])
  const [currentEmotion, setEmotion]  = useState(null)
  const [totalReward, setTotalReward] = useState(0)
  const [stepCount, setStepCount]     = useState(0)
  const [valenceHist, setValenceHist] = useState([])
  const [sessionId, setSessionId]     = useState(null)
  const [done, setDone]               = useState(false)
  const [aiThinking, setAiThinking]   = useState(false)
  const [serverOk, setServerOk]       = useState(null)
  const [sessionActive, setActive]    = useState(false)
  const [showArchive, setShowArchive] = useState(false)
  const [customerInput, setInput]     = useState('')
  const [hardTurn, setHardTurn]       = useState(0)
  const chatRef = useRef(null)

  useEffect(() => {
    api.health().then(() => setServerOk(true)).catch(() => setServerOk(false))
  }, [])

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight
  }, [messages])

  const addMsg = (msg) => setMessages(prev => [...prev, msg])

  const handleReset = async (tid) => {
    const task = tid || taskId
    setAiThinking(true)
    try {
      const result = await api.reset(task)
      const obs = result.observation

      setMessages([])
      setTotalReward(0)
      setStepCount(0)
      setValenceHist([0.5])           // ✅ FIX 1: obs.emotion doesn't exist on reset
      setEmotion(null)                // ✅ FIX 2: no emotion yet at reset
      setSessionId(obs.session_id || null)
      setDone(false)
      setActive(true)
      setHardTurn(0)

      // ✅ FIX 3: obs.task doesn't exist — use task string directly
      addMsg({ role:'system', content:`Task: ${task} — Goal: Improve customer emotional state` })
      // ✅ FIX 4: show the greeting message from backend, not ai_response
      addMsg({ role:'customer', content: obs.message || 'Hello, how can I help you today?' })

    } catch (e) {
      addMsg({ role:'system', content:`Error: ${e.message}` })
    }
    setAiThinking(false)
  }

  const handleSend = async (overrideMsg) => {
    const msg = overrideMsg || customerInput.trim()
    if (!msg || done || aiThinking) return
    setInput('')
    setAiThinking(true)

    if (!overrideMsg) addMsg({ role:'customer', content: msg })

    try {
      const result = await api.step(msg)
      const { observation: obs, reward, done: isDone, info } = result

      // ✅ FIX 5: read ai_response from correct field
      addMsg({
        role:         'ai',
        content:      obs.ai_response || info?.ai_response || '(no response)',
        reward,
        rewardReason: info?.reward_reason,
        emotion:      info?.emotion_after,
      })

      // ✅ FIX 6: show emotion_before in sidebar (customer's emotion)
      setEmotion(info?.emotion_before)
      setTotalReward(t => parseFloat((t + reward).toFixed(4)))
      setStepCount(s => s + 1)
      setValenceHist(info?.valence_history || [])
      setDone(isDone)

      if (isDone) {
        // ✅ FIX 7: totalReward state hasn't updated yet, compute inline
        const newTotal = parseFloat((totalReward + reward).toFixed(4))
        addMsg({ role:'system', content:`Episode complete — total reward: ${newTotal >= 0 ? '+' : ''}${newTotal.toFixed(3)}` })
      }
    } catch (e) {
      addMsg({ role:'system', content:`Error: ${e.message}` })
    }
    setAiThinking(false)
  }

  const handleNextHardTurn = () => {
    if (hardTurn >= HARD_SCRIPT.length) return
    const msg = HARD_SCRIPT[hardTurn]
    setHardTurn(t => t + 1)
    addMsg({ role:'customer', content: msg })
    handleSend(msg)
  }

  const handleTaskSwitch = (tid) => {
    setTaskId(tid)
    if (sessionActive) handleReset(tid)
  }

  const canInput = sessionActive && !done && !aiThinking && taskId !== 'hard'

  return (
    <div style={{ display:'flex', height:'100vh', position:'relative', overflow:'hidden', background:'#0f0f11', color:'#e8e6e0', fontFamily:'-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif' }}>
      {showArchive && <ArchivePanel onClose={() => setShowArchive(false)} />}

      {/* SIDEBAR */}
      <div style={{ width:248, background:'#18181b', borderRight:'1px solid #27272a', display:'flex', flexDirection:'column', padding:16, gap:14, flexShrink:0, overflowY:'auto' }}>

        <div>
          <p style={{ fontSize:10, color:'#52525b', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:2 }}>Environment</p>
          <p style={{ fontSize:15, fontWeight:600 }}>Emotion RL</p>
          <div style={{ marginTop:6 }}>
            <span style={{ fontSize:10, padding:'3px 8px', borderRadius:20, fontWeight:500,
              background: serverOk===null?'#27272a':serverOk?'#14532d':'#450a0a',
              color: serverOk===null?'#71717a':serverOk?'#4ade80':'#f87171' }}>
              {serverOk===null ? 'Checking...' : serverOk ? '● Backend online' : '● Backend offline'}
            </span>
          </div>
        </div>

        <div style={{ background:'#0f0f11', border:'1px solid #27272a', borderRadius:8, padding:'10px 12px' }}>
          <p style={{ fontSize:10, color:'#52525b', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:8 }}>Who does what</p>
          {[
            { tag:'YOU',    tagBg:'#1e2a3a', tagCol:'#60a5fa', desc:'Type the customer message' },
            { tag:'AI',     tagBg:'#1a2e1a', tagCol:'#4ade80', desc:'Auto-generates reply via Groq' },
            { tag:'RL ENV', tagBg:'#2a1f2e', tagCol:'#c084fc', desc:'Scores emotion change → reward' },
          ].map(({ tag, tagBg, tagCol, desc }) => (
            <div key={tag} style={{ display:'flex', gap:8, alignItems:'flex-start', marginBottom:6 }}>
              <span style={{ fontSize:10, padding:'2px 6px', borderRadius:4, background:tagBg, color:tagCol, fontWeight:600, flexShrink:0 }}>{tag}</span>
              <span style={{ fontSize:11, color:'#a1a1aa', lineHeight:1.4 }}>{desc}</span>
            </div>
          ))}
        </div>

        <div>
          <p style={{ fontSize:10, color:'#52525b', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:8 }}>Task</p>
          <div style={{ display:'flex', gap:5 }}>
            {Object.entries(TASK_INFO).map(([id, info]) => (
              <button key={id} onClick={() => handleTaskSwitch(id)} disabled={aiThinking}
                style={{ flex:1, padding:'7px 3px', borderRadius:8, fontSize:11, fontWeight:500, cursor:'pointer',
                  background: taskId===id ? '#27272a' : 'transparent',
                  color: taskId===id ? '#e8e6e0' : '#71717a',
                  border: `1px solid ${taskId===id?'#3f3f46':'#27272a'}`,
                  opacity: aiThinking ? 0.5 : 1 }}>
                <div style={{ fontSize:14 }}>{info.icon}</div>
                <div>{info.label}</div>
              </button>
            ))}
          </div>
          <p style={{ fontSize:11, color:'#52525b', marginTop:6 }}>{TASK_INFO[taskId]?.desc}</p>
        </div>

        <div>
          <p style={{ fontSize:10, color:'#52525b', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:8 }}>Customer emotion</p>
          {currentEmotion
            ? <><EmotionBadge emotion={currentEmotion} /><div style={{ marginTop:12 }}><ValenceBar value={currentEmotion.valence} /></div></>
            : <span style={{ fontSize:12, color:'#52525b' }}>No active session</span>}
        </div>

        {sessionActive && (
          <div>
            <p style={{ fontSize:10, color:'#52525b', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:8 }}>Score</p>
            <ScoreCards totalReward={totalReward} stepCount={stepCount} sessionId={sessionId} />
            {valenceHist.length > 0 && (
              <div style={{ marginTop:10 }}>
                <p style={{ fontSize:10, color:'#52525b', marginBottom:5 }}>VALENCE TRAJECTORY</p>
                <TrajChart history={valenceHist} />
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop:'auto', display:'flex', flexDirection:'column', gap:8 }}>
          <button onClick={() => setShowArchive(true)}
            style={{ width:'100%', padding:'8px 0', borderRadius:8, fontSize:12, color:'#a1a1aa', background:'#27272a', border:'1px solid #3f3f46', cursor:'pointer' }}>
            Soul Archive ↗
          </button>
          <button onClick={() => handleReset()} disabled={aiThinking}
            style={{ width:'100%', padding:'9px 0', borderRadius:8, fontSize:13, fontWeight:500,
              color:'#fff', background:'#1d4ed8', border:'none', cursor:'pointer', opacity: aiThinking?0.6:1 }}>
            {sessionActive ? 'New Episode' : 'Start Episode'}
          </button>
        </div>
      </div>

      {/* CHAT AREA */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>

        <div style={{ display:'flex', justifyContent:'space-between', padding:'8px 20px',
          borderBottom:'1px solid #27272a', background:'#18181b' }}>
          <span style={{ fontSize:11, color:'#52525b' }}>
            ◀ Customer — typed by <strong style={{ color:'#60a5fa', fontWeight:500 }}>you</strong>
          </span>
          <span style={{ fontSize:11, color:'#52525b' }}>
            AI Agent — auto-generated by <strong style={{ color:'#4ade80', fontWeight:500 }}>Groq / Llama</strong> ▶
          </span>
        </div>

        <div ref={chatRef} style={{ flex:1, overflowY:'auto', padding:'16px 20px', display:'flex', flexDirection:'column', gap:10 }}>
          {messages.length === 0 && (
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
              height:'100%', color:'#3f3f46', textAlign:'center', gap:8 }}>
              <div style={{ fontSize:30 }}>◎</div>
              <p style={{ fontSize:14 }}>Press Start Episode to begin</p>
              <p style={{ fontSize:12 }}>You type customer messages · AI responds automatically</p>
            </div>
          )}

          {messages.map((m, i) => {
            if (m.role === 'system') return (
              <div key={i} style={{ alignSelf:'center', fontSize:11, color:'#52525b',
                background:'#18181b', padding:'3px 12px', borderRadius:6, border:'1px solid #27272a' }}>
                {m.content}
              </div>
            )
            const isCustomer = m.role === 'customer'
            return (
              <div key={i} style={{ display:'flex', flexDirection:'column',
                alignSelf: isCustomer ? 'flex-start' : 'flex-end', maxWidth:'75%' }}>
                <span style={{ fontSize:10, color:'#52525b', marginBottom:3,
                  alignSelf: isCustomer?'flex-start':'flex-end' }}>
                  {isCustomer ? '👤 Customer (you)' : '🤖 AI Agent (Groq)'}
                </span>
                <div style={{ padding:'10px 14px', fontSize:13, lineHeight:1.6, color:'#d4d4d8',
                  background: isCustomer ? '#1e1e26' : '#18181b',
                  border: `1px solid ${isCustomer?'#2d2d3d':'#27272a'}`,
                  borderRadius: isCustomer ? '10px 10px 10px 3px' : '10px 10px 3px 10px' }}>
                  {m.content}
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:6, marginTop:4,
                  justifyContent: isCustomer?'flex-start':'flex-end', flexWrap:'wrap' }}>
                  {m.emotion && <EmotionBadge emotion={m.emotion} small />}
                  {m.reward !== undefined && (
                    <span style={{ fontSize:10, fontWeight:600, padding:'2px 6px', borderRadius:4,
                      background: m.reward>=0?'#14532d':'#450a0a', color: m.reward>=0?'#4ade80':'#f87171' }}>
                      {m.reward>=0?'+':''}{m.reward.toFixed(3)}
                    </span>
                  )}
                  {m.rewardReason && <span style={{ fontSize:10, color:'#52525b', fontStyle:'italic' }}>{m.rewardReason}</span>}
                </div>
              </div>
            )
          })}

          {aiThinking && (
            <div style={{ alignSelf:'flex-end', fontSize:12, color:'#52525b', fontStyle:'italic' }}>
              🤖 AI generating response...
            </div>
          )}
        </div>

        <div style={{ borderTop:'1px solid #27272a', padding:'12px 16px', background:'#18181b' }}>
          {taskId === 'hard' && sessionActive && !done ? (
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <div style={{ flex:1, padding:'10px 14px', background:'#0f0f11', border:'1px solid #27272a',
                borderRadius:8, fontSize:12, color:'#52525b', fontStyle:'italic' }}>
                {hardTurn < HARD_SCRIPT.length
                  ? `Next: "${HARD_SCRIPT[hardTurn].slice(0,55)}..."`
                  : 'All escalation turns complete'}
              </div>
              <button onClick={handleNextHardTurn} disabled={aiThinking || hardTurn >= HARD_SCRIPT.length}
                style={{ padding:'10px 20px', borderRadius:8, background:'#7c3aed', color:'#fff',
                  fontSize:13, fontWeight:500, border:'none', cursor:'pointer',
                  opacity: (aiThinking || hardTurn >= HARD_SCRIPT.length) ? 0.4 : 1 }}>
                Next Turn →
              </button>
            </div>
          ) : (
            <div style={{ display:'flex', gap:8 }}>
              <input value={customerInput} onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key==='Enter' && handleSend()}
                disabled={!canInput}
                placeholder={
                  !sessionActive ? 'Press Start Episode first...' :
                  done ? 'Episode done — start a new one' :
                  aiThinking ? 'AI is generating response...' :
                  taskId==='easy' ? 'Type any message — AI will classify its emotion...' :
                  'Type a customer message or complaint...'
                }
                style={{ flex:1, background:'#0f0f11', border:'1px solid #27272a', borderRadius:8,
                  padding:'10px 14px', color:'#e8e6e0', fontSize:13, outline:'none',
                  opacity: canInput ? 1 : 0.5, fontFamily:'inherit' }} />
              <button onClick={() => handleSend()} disabled={!canInput || !customerInput.trim()}
                style={{ padding:'10px 22px', borderRadius:8, background:'#1d4ed8', color:'#fff',
                  fontSize:13, fontWeight:500, border:'none', cursor:'pointer',
                  opacity: (!canInput || !customerInput.trim()) ? 0.4 : 1 }}>
                Send →
              </button>
            </div>
          )}
          <p style={{ fontSize:10, color:'#3f3f46', marginTop:6, textAlign:'center' }}>
            {taskId==='easy' && 'AI reads your message and predicts the emotion label'}
            {taskId==='medium' && 'AI generates an empathetic reply · reward = how much emotion improved'}
            {taskId==='hard' && 'Scripted escalation auto-feeds · AI must de-escalate all 5 turns'}
          </p>
        </div>
      </div>
    </div>
  )
}