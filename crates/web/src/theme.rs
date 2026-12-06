//! Theme state: Neko (relaxing) vs Cyber (coding), a palette for each, light/dark, motion.

use leptos::prelude::*;
use wasm_bindgen::{closure::Closure, JsCast};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Neko,
    Cyber,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scheme {
    Light,
    Dark,
    System,
}

pub struct Variant {
    pub id: &'static str,
    pub name: &'static str,
    pub blurb: &'static str,
    /// Preview swatches: background, surface, accent, accent 2.
    pub swatch: [&'static str; 4],
}

pub const NEKO_VARIANTS: &[Variant] = &[
    Variant {
        id: "forest-waterfall",
        name: "Forest Waterfall",
        blurb: "Falling water and mist",
        swatch: ["#eaf5ee", "#f8fffa", "#2b6650", "#326783"],
    },
    Variant {
        id: "dandelion",
        name: "Dandelion",
        blurb: "Seeds drifting at sunset",
        swatch: ["#faf0e9", "#fffaf6", "#904b66", "#70529b"],
    },
    Variant {
        id: "snowy-mountains",
        name: "Snowy Mountains",
        blurb: "Clouds moving between the peaks",
        swatch: ["#eaf1f7", "#f9fcff", "#375c83", "#2c7182"],
    },
    Variant {
        id: "misty-forest",
        name: "Misty Forest",
        blurb: "Fog rolling over the trees",
        swatch: ["#eff2e7", "#fafcf5", "#435d32", "#8a5827"],
    },
    Variant {
        id: "comet-night",
        name: "Comet Night",
        blurb: "A shimmer across the night sky",
        swatch: ["#ebefff", "#fafaff", "#4d51a0", "#235d8a"],
    },
    Variant {
        id: "autumn-overlook",
        name: "Autumn Overlook",
        blurb: "Leaves blowing along the road",
        swatch: ["#f9f1e5", "#fffaf3", "#875020", "#4a673b"],
    },
];

pub const CYBER_VARIANTS: &[Variant] = &[
    Variant {
        id: "zhuang-fangyi",
        name: "Zhuang Fangyi",
        blurb: "Teal light behind the character",
        swatch: ["#0b201e", "#152c2b", "#78e8cc", "#fea5c8"],
    },
    Variant {
        id: "castorice",
        name: "Castorice",
        blurb: "Butterflies in violet light",
        swatch: ["#1a1027", "#271838", "#d8a1ff", "#ffadf4"],
    },
    Variant {
        id: "robin",
        name: "Robin",
        blurb: "Feathers drifting under stage lights",
        swatch: ["#12172b", "#202840", "#bdc7ff", "#e6aaf3"],
    },
    Variant {
        id: "winter-warrior",
        name: "Winter Warrior",
        blurb: "Snow blowing past a still silhouette",
        swatch: ["#101b28", "#1b2c40", "#a4d3ff", "#aff0ee"],
    },
    Variant {
        id: "tomb-raider",
        name: "Tomb Raider",
        blurb: "Cold mist drifting to the left of the portrait",
        swatch: ["#131e27", "#24333d", "#a5d4e8", "#f5c8a9"],
    },
    Variant {
        id: "ember-battlefield",
        name: "Ember Battlefield",
        blurb: "Smoke and embers behind the character",
        swatch: ["#23170f", "#342318", "#ffbd7c", "#ffe29b"],
    },
];

#[derive(Clone, Copy)]
pub struct Theme {
    pub mode: RwSignal<Mode>,
    pub neko_variant: RwSignal<&'static str>,
    pub cyber_variant: RwSignal<&'static str>,
    pub scheme: RwSignal<Scheme>,
    pub motion: RwSignal<bool>,
    system_dark: RwSignal<bool>,
    /// The user's own background pictures, by palette id.
    pub wallpapers: RwSignal<Vec<neko_shared::Wallpaper>>,
}

const STORAGE_KEY: &str = "neko.theme";

fn storage() -> Option<web_sys::Storage> {
    web_sys::window()?.local_storage().ok().flatten()
}

pub fn load_pref(key: &str) -> Option<String> {
    storage()?.get_item(key).ok().flatten()
}

pub fn save_pref(key: &str, value: &str) {
    if let Some(s) = storage() {
        let _ = s.set_item(key, value);
    }
}

fn find(list: &'static [Variant], id: &str, default: &'static str) -> &'static str {
    list.iter().find(|v| v.id == id).map_or(default, |v| v.id)
}

impl Theme {
    pub fn init() -> Self {
        let saved = load_pref(STORAGE_KEY).unwrap_or_default();
        let parts: Vec<&str> = saved.split('|').collect();
        let get = |i: usize| parts.get(i).copied().unwrap_or("");
        // Removed scene IDs fall back to the leading choice without deleting any saved wallpapers.
        let neko_saved = if matches!(get(5), "2" | "3") { get(1) } else { "" };
        let cyber_saved = get(2);
        let window = web_sys::window().expect("window");
        let mq = window.match_media("(prefers-color-scheme: dark)").ok().flatten();
        let reduce_motion =
            window.match_media("(prefers-reduced-motion: reduce)").ok().flatten().is_some_and(|m| m.matches());

        let theme = Theme {
            mode: RwSignal::new(if get(0) == "cyber" { Mode::Cyber } else { Mode::Neko }),
            neko_variant: RwSignal::new(find(NEKO_VARIANTS, neko_saved, "forest-waterfall")),
            cyber_variant: RwSignal::new(find(CYBER_VARIANTS, cyber_saved, "zhuang-fangyi")),
            scheme: RwSignal::new(match get(3) {
                "light" => Scheme::Light,
                "dark" => Scheme::Dark,
                _ => Scheme::System,
            }),
            motion: RwSignal::new(match get(4) {
                "0" => false,
                "1" => true,
                _ => !reduce_motion,
            }),
            system_dark: RwSignal::new(mq.as_ref().is_some_and(|m| m.matches())),
            wallpapers: RwSignal::new(Vec::new()),
        };

        if let Some(mq) = mq {
            let sd = theme.system_dark;
            let cb =
                Closure::<dyn Fn(web_sys::MediaQueryList)>::new(move |m: web_sys::MediaQueryList| sd.set(m.matches()));
            mq.set_onchange(Some(cb.as_ref().unchecked_ref()));
            cb.forget(); // lives for the whole app
        }

        Effect::new(move |_| theme.apply());
        theme
    }

    pub fn fixed_dark_scene(&self) -> bool {
        self.mode.get() == Mode::Cyber
    }

    pub fn is_dark(&self) -> bool {
        if self.fixed_dark_scene() {
            return true;
        }
        match self.scheme.get() {
            Scheme::Light => false,
            Scheme::Dark => true,
            Scheme::System => self.system_dark.get(),
        }
    }

    pub fn variant(&self) -> &'static str {
        match self.mode.get() {
            Mode::Neko => self.neko_variant.get(),
            Mode::Cyber => self.cyber_variant.get(),
        }
    }

    pub fn toggle_mode(&self) {
        self.mode.update(|m| *m = if *m == Mode::Neko { Mode::Cyber } else { Mode::Neko });
    }

    pub fn toggle_dark(&self) {
        let dark = self.is_dark();
        self.scheme.set(if dark { Scheme::Light } else { Scheme::Dark });
    }

    fn apply(&self) {
        let mode = if self.mode.get() == Mode::Cyber { "cyber" } else { "neko" };
        let variant = self.variant();
        let dark = self.is_dark();
        let motion = self.motion.get();
        if let Some(root) = web_sys::window().and_then(|w| w.document()).and_then(|d| d.document_element()) {
            let _ = root.set_attribute("data-mode", mode);
            let _ = root.set_attribute("data-variant", variant);
            let _ = root.set_attribute("data-scheme", if dark { "dark" } else { "light" });
            let _ = root.set_attribute("data-motion", if motion { "on" } else { "off" });
        }
        let scheme = match self.scheme.get() {
            Scheme::Light => "light",
            Scheme::Dark => "dark",
            Scheme::System => "system",
        };
        save_pref(
            STORAGE_KEY,
            &format!(
                "{mode}|{}|{}|{scheme}|{}|3",
                self.neko_variant.get(),
                self.cyber_variant.get(),
                if motion { "1" } else { "0" }
            ),
        );
    }
}
