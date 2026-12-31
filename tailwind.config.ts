import type { Config } from 'tailwindcss'

export default <Partial<Config>>{
  theme: {
    extend: {
      fontFamily: {
        // --font-language is the extra font of a language whose letters the website's font does not have (Chinese,
        // Japanese, Korean, Thai). app/app.vue sets it on pages in such a language; elsewhere it changes nothing.
        sans: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', 'var(--font-language, "Plus Jakarta Sans Variable")', 'ui-sans-serif', 'system-ui', '"Noto Sans"', '"Microsoft YaHei"', '"Yu Gothic"', '"Malgun Gothic"', '"Leelawadee UI"', 'sans-serif']
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        // The faint tint of a field or a small box on the white page. Cream on SEOExpress, a cool grey here: the name stayed.
        cream: '#f8f8fc'
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      boxShadow: {
        soft: '0 1px 2px rgba(40,30,80,0.04), 0 10px 30px -12px rgba(40,30,80,0.15)',
        pop: '0 20px 50px -20px rgba(108,71,255,0.45)'
      }
    }
  }
}
