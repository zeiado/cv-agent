// cv-agent "classic" template: single column, no tables, icons or graphics, so ATS parsers read it in order.
// Data arrives as JSON in sys.inputs.data. All values are inserted as plain text, never evaluated as markup.

#let cv = json(bytes(sys.inputs.at("data")))
#let b = cv.at("basics")
#let get(d, k, default: none) = if type(d) == dictionary and k in d { d.at(k) } else { default }

#set document(title: get(b, "name", default: "CV"), author: get(b, "name", default: ""))
#set page(paper: sys.inputs.at("paper", default: "a4"), margin: (x: 1.7cm, y: 1.5cm))
#set text(font: ("Libertinus Serif", "New Computer Modern", "DejaVu Sans"), size: 10.5pt, lang: "en")
#set par(justify: false, leading: 0.55em)
#set list(indent: 0.6em, body-indent: 0.5em, spacing: 0.45em)

#let fmt-date(d) = {
  if d == none or d == "" { return "" }
  let months = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
  let parts = d.split("-")
  if parts.len() >= 2 { months.at(int(parts.at(1)) - 1) + " " + parts.at(0) } else { parts.at(0) }
}
#let range(e) = {
  let s = fmt-date(get(e, "startDate"))
  let f = get(e, "endDate")
  if s == "" { fmt-date(f) } else if f == none or f == "" { s + " – Present" } else { s + " – " + fmt-date(f) }
}

#let section(title) = {
  v(0.7em)
  text(size: 11.5pt, weight: "bold", upper(title))
  v(-0.6em)
  line(length: 100%, stroke: 0.5pt)
  v(-0.2em)
}

#let entry(left-top, right-top, left-bottom: "", right-bottom: "") = {
  block(breakable: false, above: 0.8em, below: 0.4em)[
    #strong(left-top) #h(1fr) #right-top \
    #if left-bottom != "" or right-bottom != "" [#emph(left-bottom) #h(1fr) #emph(right-bottom)]
  ]
}

#let bullets(items) = if items != none and items.len() > 0 { list(..items.map(i => [#i])) }

// ---------- Header ----------
#align(center)[
  #text(size: 20pt, weight: "bold", get(b, "name", default: ""))
  #if get(b, "label") != none [ \ #text(size: 11.5pt, get(b, "label")) ]
  #v(-0.3em)
  #{
    let loc = get(b, "location")
    let city = if loc != none { (get(loc, "city"), get(loc, "region"), get(loc, "countryCode")).filter(x => x != none and x != "").join(", ") } else { none }
    let bits = (get(b, "email"), get(b, "phone"), city, get(b, "url"))
    for p in get(b, "profiles", default: ()) { bits.push(get(p, "url", default: get(p, "username"))) }
    text(size: 9.5pt, bits.filter(x => x != none and x != "").join("  |  "))
  }
]

#if get(b, "summary") != none {
  section("Summary")
  get(b, "summary")
}

#let work = get(cv, "work", default: ())
#if work.len() > 0 {
  section("Experience")
  for w in work {
    entry(get(w, "position", default: get(w, "name")), range(w),
      left-bottom: if get(w, "position") != none { get(w, "name") } else { "" },
      right-bottom: get(w, "location", default: ""))
    if get(w, "summary") != none [#get(w, "summary")]
    bullets(get(w, "highlights"))
  }
}

#let projects = get(cv, "projects", default: ())
#if projects.len() > 0 {
  section("Projects")
  for p in projects {
    entry(get(p, "name"), range(p), left-bottom: get(p, "url", default: ""))
    if get(p, "description") != none [#get(p, "description")]
    bullets(get(p, "highlights"))
  }
}

#let edu = get(cv, "education", default: ())
#if edu.len() > 0 {
  section("Education")
  for e in edu {
    let degree = (get(e, "studyType"), get(e, "area")).filter(x => x != none and x != "").join(", ")
    entry(get(e, "institution"), range(e), left-bottom: if degree == none { "" } else { degree },
      right-bottom: if get(e, "score") != none { "Grade: " + get(e, "score") } else { "" })
  }
}

#let skills = get(cv, "skills", default: ())
#if skills.len() > 0 {
  section("Skills")
  for s in skills {
    let kw = get(s, "keywords", default: ())
    [#strong(get(s, "name")): #kw.join(", ") \ ]
  }
}

#let certs = get(cv, "certificates", default: ())
#if certs.len() > 0 {
  section("Certifications")
  bullets(certs.map(c => (get(c, "name"), get(c, "issuer"), fmt-date(get(c, "date"))).filter(x => x != none and x != "").join(" — ")))
}

#let awards = get(cv, "awards", default: ())
#if awards.len() > 0 {
  section("Awards")
  bullets(awards.map(a => (get(a, "title"), get(a, "awarder"), fmt-date(get(a, "date"))).filter(x => x != none and x != "").join(" — ")))
}

#let langs = get(cv, "languages", default: ())
#if langs.len() > 0 {
  section("Languages")
  langs.map(l => get(l, "language") + if get(l, "fluency") != none { " (" + get(l, "fluency") + ")" } else { "" }).join(", ")
}
