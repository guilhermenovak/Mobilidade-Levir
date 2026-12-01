import { useState } from "react";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import {
  supabase,
  phoneAuthEnabled,
  checkAuthError,
  validatePhone,
  getSession,
  canResetPassword,
  ensureBackendCurrent,
} from "./auth";
import { requestPhoneLink } from "../../../packages/client/phone-link.mjs";

function Input({ label, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input required {...props} />
    </label>
  );
}
export function SupabaseLogin({ onLogin, Brand }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("passenger");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [phoneRegister, setPhoneRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  function change(value) {
    setMode(value);
    setError("");
    setMessage("");
    setCode("");
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await ensureBackendCurrent();
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}/auth/reset`,
        });
        checkAuthError(error);
        setMessage(
          "Se este e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.",
        );
      } else if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name, role },
            emailRedirectTo: `${location.origin}/auth/callback`,
          },
        });
        checkAuthError(error);
        if (!data.session)
          setMessage(
            "Confira seu e-mail para confirmar o cadastro antes de entrar.",
          );
        else onLogin(getSession());
      } else if (mode === "sms") {
        const { error } = await supabase.auth.signInWithOtp({
          phone: validatePhone(phone),
          options: {
            shouldCreateUser: phoneRegister,
            ...(phoneRegister ? { data: { name, role } } : {}),
          },
        });
        checkAuthError(error);
        setMode("verify");
        setMessage("Digite o código recebido por SMS.");
      } else if (mode === "verify") {
        const { error } = await supabase.auth.verifyOtp({
          phone: validatePhone(phone),
          token: code,
          type: "sms",
        });
        checkAuthError(error);
        onLogin(getSession());
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        checkAuthError(error);
        onLogin(getSession());
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const registration = mode === "register" || (mode === "sms" && phoneRegister);
  return (
    <main className="login-layout">
      <section className="login-story">
        <Brand />
        <div>
          <span className="eyebrow light">CADA CAMINHO, UMA POSSIBILIDADE</span>
          <h1>
            A cidade se move.
            <br />A gente conecta.
          </h1>
          <p>Sua conta protegida. Seus caminhos conectados.</p>
        </div>
        <small>Mobilidade · Banco e autenticação Supabase</small>
      </section>
      <section className="login-form">
        <div className="login-box">
          <span className="eyebrow">BEM-VINDO À MOBILIDADE</span>
          <h2>
            {
              {
                login: "Entre na sua conta",
                register: "Crie sua conta",
                forgot: "Recupere seu acesso",
                sms: "Acesso por telefone",
                verify: "Confirme seu telefone",
              }[mode]
            }
          </h2>
          <p className="muted">
            {mode === "forgot"
              ? "Enviaremos um link para você criar uma nova senha."
              : "Acesse como passageiro ou motorista. Motoristas precisam de aprovação."}
          </p>
          <form onSubmit={submit}>
            {mode === "sms" && (
              <label className="field">
                <span>Tipo de acesso</span>
                <select
                  value={phoneRegister ? "register" : "login"}
                  onChange={(e) =>
                    setPhoneRegister(e.target.value === "register")
                  }
                >
                  <option value="login">
                    Já tenho uma conta com telefone verificado
                  </option>
                  <option value="register">Criar uma conta por telefone</option>
                </select>
              </label>
            )}
            {registration && (
              <>
                <Input
                  label="Seu nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  autoComplete="name"
                />
                <label className="field">
                  <span>Seu perfil</span>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="passenger">Passageiro</option>
                    <option value="driver">Motorista</option>
                  </select>
                </label>
              </>
            )}
            {["login", "register", "forgot"].includes(mode) && (
              <Input
                label="E-mail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            )}
            {["login", "register"].includes(mode) && (
              <Input
                label="Senha"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
              />
            )}{" "}
            {mode === "sms" && (
              <Input
                label="Telefone com código do país"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+5511999999999"
                autoComplete="tel"
              />
            )}
            {mode === "verify" && (
              <Input
                label="Código SMS"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                minLength={6}
                maxLength={10}
              />
            )}{" "}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="alert success" role="status">
                {message}
              </p>
            )}
            <button className="primary full" disabled={busy}>
              {busy
                ? "Aguarde…"
                : {
                    login: "Entrar",
                    register: "Criar conta",
                    forgot: "Enviar instruções",
                    sms: "Enviar código SMS",
                    verify: "Validar código",
                  }[mode]}
              <ArrowRight size={18} />
            </button>
          </form>
          {mode === "login" ? (
            <>
              <button
                className="text-button full"
                onClick={() => change("forgot")}
              >
                Esqueci minha senha
              </button>
              <button
                className="text-button full"
                onClick={() => change("register")}
              >
                Criar uma conta
              </button>
              {phoneAuthEnabled && (
                <button
                  className="secondary full"
                  onClick={() => change("sms")}
                >
                  Entrar ou cadastrar por SMS
                </button>
              )}
            </>
          ) : (
            <button
              className="text-button full"
              onClick={() => change("login")}
            >
              Voltar ao login
            </button>
          )}
          <div className="demo-box">
            <span className="eyebrow">
              <ShieldCheck size={14} /> AUTENTICAÇÃO SUPABASE
            </span>
            <small>
              Use uma conta real cadastrada neste projeto. As contas
              demonstrativas não são migradas.
            </small>
          </div>
        </div>
      </section>
    </main>
  );
}
export function ResetPassword({ onDone }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (password !== confirm)
        throw new Error("As senhas precisam ser iguais.");
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !canResetPassword(data.user?.id))
        throw new Error(
          "Link expirado. Solicite uma nova recuperação de senha.",
        );
      const { error } = await supabase.auth.updateUser({ password });
      checkAuthError(error);
      await supabase.auth.signOut();
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="loading">
      <section className="card auth-reset">
        <span className="eyebrow">RECUPERAÇÃO DE ACESSO</span>
        <h1>{done ? "Senha atualizada" : "Crie uma nova senha"}</h1>
        {done ? (
          <>
            <p className="muted">Entre novamente com a nova senha.</p>
            <button className="primary full" onClick={onDone}>
              Voltar ao login
              <Check size={17} />
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            <Input
              label="Nova senha"
              type="password"
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <Input
              label="Confirme a senha"
              type="password"
              minLength={8}
              maxLength={128}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? "Salvando…" : "Salvar nova senha"}
            </button>
            <button className="text-button full" type="button" onClick={onDone}>
              Voltar ao login
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
export function VerifiedPhone() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!phoneAuthEnabled) return null;
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        const sending = await requestPhoneLink(supabase, validatePhone(phone));
        setSent(sending);
        setMessage(
          sending
            ? "Código enviado. Confirme para ativar o login por SMS."
            : "Este telefone já está verificado.",
        );
      } else {
        const { error } = await supabase.auth.verifyOtp({
          phone: validatePhone(phone),
          token: code,
          type: "phone_change",
        });
        checkAuthError(error);
        setSent(false);
        setCode("");
        setMessage("Telefone de acesso verificado.");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="auth-phone" onSubmit={submit}>
      <h2>Telefone de acesso</h2>
      <p className="muted small">
        Verifique seu telefone para entrar por SMS. O número de contato do
        WhatsApp é configurado separadamente.
      </p>
      <Input
        label="Telefone de acesso"
        type="tel"
        disabled={sent}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="+5511999999999"
      />
      {sent && (
        <Input
          label="Código SMS"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="one-time-code"
          minLength={6}
          maxLength={10}
        />
      )}{" "}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="muted small" role="status">
          {message}
        </p>
      )}
      <button className="secondary" disabled={busy}>
        {busy ? "Aguarde…" : sent ? "Confirmar telefone" : "Enviar código"}
      </button>
      {sent && (
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setSent(false);
            setCode("");
          }}
        >
          Alterar telefone
        </button>
      )}
    </form>
  );
}
