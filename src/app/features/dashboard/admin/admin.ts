import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminMfaApi } from '../../../core/services/admin-mfa';
import { AuthService } from '../../../core/services/auth';
import { ModulesService } from '../../../core/services/modules';
import { AdminDashboardService } from '../../../core/services/admin-dashboard';
import {
  AdminSectionContent,
  CourseModuleResponse,
  ModuleSummary,
  ProgressStatus,
  SectionType
} from '../../../core/models/course-module.model';
import { AdminOverview, StudentOverview } from '../../../core/models/admin-dashboard.model';
import { UserStatus } from '../../../core/models/user.model';
import { LogoComponent } from '../../../shared/ui/logo';
import { IconComponent } from '../../../shared/ui/icon';
import { ModuleCoverComponent, ModuleCoverKey } from '../../../shared/ui/module-cover';
import { CoverPickerComponent } from '../../../shared/ui/cover-picker';
import { transientMessage } from '../../../shared/ui/transient-message';
import { LineChartComponent, LinePoint } from '../../../shared/ui/line-chart';
import { BarChartComponent, BarGroup, BarSeries } from '../../../shared/ui/bar-chart';
import { ProfileComponent } from '../../profile/profile';
import { AvatarComponent } from '../../../shared/ui/avatar';
import { AdminComposeComponent } from '../../messages/admin-compose';

interface OptionDraft {
  text: string;
  correct: boolean;
  /** Por qué esta opción es correcta o un error (se muestra al estudiante al elegirla). */
  feedback: string;
}

interface QuestionDraft {
  prompt: string;
  /** Qué pasó, por qué es riesgoso y cómo evitarlo (se muestra al resolver la pregunta). */
  explanation: string;
  options: OptionDraft[];
}

interface SectionDraft {
  sectionId: string;
  type: SectionType;
  order: number;
  title: string;
  content: string;
  imageUrl1: string;
  imageUrl2: string;
  videoUrl: string;
  questions: QuestionDraft[];
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    LogoComponent,
    IconComponent,
    ModuleCoverComponent,
    CoverPickerComponent,
    LineChartComponent,
    BarChartComponent,
    ProfileComponent,
    AvatarComponent,
    AdminComposeComponent
  ],
  host: { '(document:keydown.escape)': 'onEscape()' },
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class AdminDashboardComponent implements OnInit {
  private authService = inject(AuthService);
  private modulesService = inject(ModulesService);
  private adminDashboardService = inject(AdminDashboardService);
  private router = inject(Router);

  readonly adminMfa = inject(AdminMfaApi).state;
  user = this.authService.currentUserSignal;
  activeTab = signal<'resumen' | 'modulos' | 'usuarios' | 'perfil' | 'mensajes'>('resumen');
  exportSuccess = transientMessage(false);

  // --- Resumen global (datos reales) ---
  overview = signal<AdminOverview | null>(null);
  overviewLoading = signal(true);
  overviewError = signal<string | null>(null);

  // --- Estudiantes (datos reales) ---
  students = signal<StudentOverview[]>([]);
  studentsLoading = signal(true);
  studentsError = signal<string | null>(null);

  // --- Detalle del progreso de un estudiante ---
  selectedStudent = signal<StudentOverview | null>(null);
  studentProgress = signal<ModuleSummary[] | null>(null);
  studentProgressLoading = signal(false);
  studentProgressError = signal<string | null>(null);
  /** Módulo cuyo reinicio de intentos espera confirmación, y el que se está procesando. */
  confirmResetId = signal<string | null>(null);
  resettingId = signal<string | null>(null);
  studentProgressMessage = transientMessage<string | null>(null);

  // --- Gestión de módulos ---
  realModules = signal<CourseModuleResponse[]>([]);
  modulesLoading = signal(false);
  modulesError = signal<string | null>(null);
  modulesMessage = transientMessage<string | null>(null);

  showCreateForm = signal(false);
  creating = signal(false);
  createError = transientMessage<string | null>(null);
  newModule: { code: string; title: string; description: string; cover: ModuleCoverKey | ''; orderIndex: number; passingScore: number } =
    { code: '', title: '', description: '', cover: '', orderIndex: 1, passingScore: 70 };
  savingCover = signal(false);

  // --- Editor de contenido y preguntas ---
  editingModule = signal<CourseModuleResponse | null>(null);
  editorSections = signal<SectionDraft[]>([]);
  editorLoading = signal(false);
  editorError = transientMessage<string | null>(null);
  editorMessage = transientMessage<string | null>(null);
  savingSectionId = signal<string | null>(null);

  completionRate = computed(() => {
    const data = this.overview();
    if (!data || data.totalStudents === 0) return 0;
    return Math.round((data.studentsCompletedAll / data.totalStudents) * 100);
  });

  /** Módulos ordenados por su posición en el catálogo. */
  private orderedModules = computed(() =>
    [...(this.overview()?.modules ?? [])].sort((a, b) => a.orderIndex - b.orderIndex)
  );

  /** Serie de la gráfica de líneas: porcentaje de estudiantes que completó cada módulo. */
  moduleProgress = computed<LinePoint[]>(() =>
    this.orderedModules().map((mod) => ({
      label: mod.code,
      value: mod.completionPercent,
      detail: mod.title
    }))
  );

  /** Serie de la gráfica de barras: estudiantes por estado en cada módulo. */
  moduleStatusGroups = computed<BarGroup[]>(() =>
    this.orderedModules().map((mod) => ({
      label: mod.code,
      detail: mod.title,
      values: [mod.completedStudents, mod.inProgressStudents, mod.failedStudents]
    }))
  );

  readonly moduleStatusSeries: BarSeries[] = [
    { label: 'Completado', tone: 'secure' },
    { label: 'En curso', tone: 'warn' },
    { label: 'No aprobado', tone: 'threat' }
  ];

  ngOnInit(): void {
    this.loadOverview();
    this.loadStudents();
    this.loadModules();
  }

  selectTab(tab: 'resumen' | 'modulos' | 'usuarios' | 'perfil' | 'mensajes'): void {
    this.activeTab.set(tab);
    if (tab === 'resumen') {
      this.loadOverview();
    } else if (tab === 'modulos') {
      this.loadModules();
    } else if (tab === 'usuarios' || tab === 'mensajes') {
      this.loadStudents();
    }
  }

  // =========================================================================
  // Resumen
  // =========================================================================

  loadOverview(): void {
    this.overviewLoading.set(true);
    this.overviewError.set(null);

    this.adminDashboardService.getOverview().subscribe({
      next: (res) => {
        this.overview.set(res.data ?? null);
        this.overviewLoading.set(false);
      },
      error: (err) => {
        this.overviewLoading.set(false);
        this.overviewError.set(this.readError(err, 'No se pudo cargar el resumen.'));
      }
    });
  }

  // =========================================================================
  // Estudiantes
  // =========================================================================

  loadStudents(): void {
    this.studentsLoading.set(true);
    this.studentsError.set(null);

    this.adminDashboardService.getStudents().subscribe({
      next: (res) => {
        this.students.set(res.data ?? []);
        this.studentsLoading.set(false);
      },
      error: (err) => {
        this.studentsLoading.set(false);
        this.studentsError.set(this.readError(err, 'No se pudieron cargar los estudiantes.'));
      }
    });
  }

  openStudentDetail(student: StudentOverview): void {
    this.selectedStudent.set(student);
    this.studentProgress.set(null);
    this.studentProgressError.set(null);
    this.studentProgressLoading.set(true);

    this.modulesService.getStudentProgress(student.userId).subscribe({
      next: (res) => {
        this.studentProgress.set(res.data ?? []);
        this.studentProgressLoading.set(false);
      },
      error: (err) => {
        this.studentProgressLoading.set(false);
        this.studentProgressError.set(this.readError(err, 'No se pudo cargar el progreso del estudiante.'));
      }
    });
  }

  closeStudentDetail(): void {
    this.selectedStudent.set(null);
    this.studentProgress.set(null);
    this.studentProgressError.set(null);
    this.studentProgressMessage.set(null);
    this.confirmResetId.set(null);
  }

  /** La práctica admite reanudar intentos si el estudiante la envió y no la aprobó. */
  canResetAttempts(module: ModuleSummary): boolean {
    return !module.passed && module.practiceAttempts > 0;
  }

  /** Primer clic pide confirmación; el segundo reanuda los intentos. */
  resetAttempts(student: StudentOverview, module: ModuleSummary): void {
    if (this.confirmResetId() !== module.moduleId) {
      this.confirmResetId.set(module.moduleId);
      this.studentProgressMessage.set(null);
      return;
    }
    this.confirmResetId.set(null);
    this.resettingId.set(module.moduleId);
    this.modulesService.resetPracticeAttempts(student.userId, module.moduleId).subscribe({
      next: (res) => {
        this.resettingId.set(null);
        this.studentProgress.set(res.data ?? []);
        this.studentProgressMessage.set(
          `Intentos de ${module.code} reanudados: ${student.firstName} vuelve a tener ${module.maxPracticeAttempts}.`
        );
        this.loadStudents();
      },
      error: (err) => {
        this.resettingId.set(null);
        this.studentProgressError.set(this.readError(err, 'No se pudieron reanudar los intentos.'));
      }
    });
  }

  /** Cambia la portada al momento (desde el editor de contenido). */
  changeCover(module: CourseModuleResponse, cover: ModuleCoverKey | ''): void {
    this.savingCover.set(true);
    this.modulesService.updateModule(module.id, { cover }).subscribe({
      next: (res) => {
        this.savingCover.set(false);
        const updated = res.data ?? { ...module, cover: cover || null };
        this.editingModule.set(updated);
        this.realModules.update((list) => list.map((m) => (m.id === updated.id ? updated : m)));
        this.editorMessage.set('Portada actualizada.');
      },
      error: (err) => {
        this.savingCover.set(false);
        this.editorError.set(this.readError(err, 'No se pudo cambiar la portada.'));
      }
    });
  }

  // =========================================================================
  // Gestión de módulos
  // =========================================================================

  loadModules(): void {
    this.modulesLoading.set(true);
    this.modulesError.set(null);

    this.modulesService.getModules(true).subscribe({
      next: (res) => {
        this.realModules.set(res.data ?? []);
        this.modulesLoading.set(false);
      },
      error: (err) => {
        this.modulesLoading.set(false);
        this.modulesError.set(this.readError(err, 'No se pudieron cargar los módulos.'));
      }
    });
  }

  openCreateForm(): void {
    this.showCreateForm.set(true);
    this.createError.set(null);
    this.modulesMessage.set(null);
  }

  cancelCreateForm(): void {
    this.showCreateForm.set(false);
    this.createError.set(null);
  }

  createModule(): void {
    const code = this.newModule.code.trim();
    const title = this.newModule.title.trim();

    if (!code || !title) {
      this.createError.set('El código y el título son obligatorios.');
      return;
    }

    this.creating.set(true);
    this.createError.set(null);

    this.modulesService
      .createModule({
        code,
        title,
        description: this.newModule.description.trim() || undefined,
        cover: this.newModule.cover || undefined,
        orderIndex: Number(this.newModule.orderIndex) || 1,
        passingScore: Number(this.newModule.passingScore)
      })
      .subscribe({
        next: (res) => {
          this.creating.set(false);
          this.showCreateForm.set(false);
          this.newModule = { code: '', title: '', description: '', cover: '', orderIndex: 1, passingScore: 70 };
          this.loadModules();
          this.loadOverview();
          this.modulesMessage.set(
            `Módulo ${res.data?.code ?? code} creado. Ahora redacta sus teorías y preguntas con “Contenido y preguntas”.`
          );
        },
        error: (err) => {
          this.creating.set(false);
          this.createError.set(this.readError(err, 'No se pudo crear el módulo.'));
        }
      });
  }

  readonly updatingVisibility = signal<string | null>(null);

  toggleActive(module: CourseModuleResponse): void {
    if (this.updatingVisibility()) return;
    this.updatingVisibility.set(module.id);
    this.modulesService.updateModule(module.id, { active: !module.active }).subscribe({
      next: () => {
        this.updatingVisibility.set(null);
        this.loadModules();
        this.loadOverview();
        this.modulesMessage.set(
          `Módulo ${module.code} ${module.active ? 'oculto a los estudiantes' : 'publicado'}.`
        );
      },
      error: (err) => {
        this.updatingVisibility.set(null);
        this.modulesMessage.set(this.readError(err, 'No se pudo cambiar el estado del módulo.'));
      }
    });
  }

  // =========================================================================
  // Editor de contenido y preguntas
  // =========================================================================

  openContentEditor(module: CourseModuleResponse): void {
    this.editingModule.set(module);
    this.editorSections.set([]);
    this.editorLoading.set(true);
    this.editorError.set(null);
    this.editorMessage.set(null);
    this.savingSectionId.set(null);

    this.modulesService.getModuleContent(module.id).subscribe({
      next: (res) => {
        this.editorSections.set((res.data ?? []).map((section) => this.toDraft(section)));
        this.editorLoading.set(false);
      },
      error: (err) => {
        this.editorLoading.set(false);
        this.editorError.set(this.readError(err, 'No se pudo cargar el contenido del módulo.'));
      }
    });
  }

  closeContentEditor(): void {
    this.editingModule.set(null);
    this.editorSections.set([]);
    this.editorError.set(null);
    this.editorMessage.set(null);
    this.savingSectionId.set(null);
  }

  setEditorTitle(sectionId: string, value: string): void {
    this.updateSection(sectionId, (draft) => ({ ...draft, title: value }));
  }

  setEditorContent(sectionId: string, value: string): void {
    this.updateSection(sectionId, (draft) => ({ ...draft, content: value }));
  }

  setMediaUrl(sectionId: string, field: 'imageUrl1' | 'imageUrl2' | 'videoUrl', value: string): void {
    this.updateSection(sectionId, draft => ({ ...draft, [field]: value }));
  }

  setQuestionPrompt(sectionId: string, questionIndex: number, value: string): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, index) =>
        index === questionIndex ? { ...question, prompt: value } : question
      )
    }));
  }

  setQuestionExplanation(sectionId: string, questionIndex: number, value: string): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, index) =>
        index === questionIndex ? { ...question, explanation: value } : question
      )
    }));
  }

  setOptionFeedback(sectionId: string, questionIndex: number, optionIndex: number, value: string): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, qIndex) =>
        qIndex === questionIndex
          ? {
              ...question,
              options: question.options.map((option, oIndex) =>
                oIndex === optionIndex ? { ...option, feedback: value } : option
              )
            }
          : question
      )
    }));
  }

  setOptionText(sectionId: string, questionIndex: number, optionIndex: number, value: string): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, qIndex) =>
        qIndex === questionIndex
          ? {
              ...question,
              options: question.options.map((option, oIndex) =>
                oIndex === optionIndex ? { ...option, text: value } : option
              )
            }
          : question
      )
    }));
  }

  setCorrectOption(sectionId: string, questionIndex: number, optionIndex: number): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, qIndex) =>
        qIndex === questionIndex
          ? {
              ...question,
              options: question.options.map((option, oIndex) => ({
                ...option,
                correct: oIndex === optionIndex
              }))
            }
          : question
      )
    }));
  }

  addQuestion(sectionId: string): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: [...draft.questions, this.emptyQuestion()]
    }));
  }

  removeQuestion(sectionId: string, questionIndex: number): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.filter((_, index) => index !== questionIndex)
    }));
  }

  addOption(sectionId: string, questionIndex: number): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, index) =>
        index === questionIndex
          ? { ...question, options: [...question.options, { text: '', correct: false, feedback: '' }] }
          : question
      )
    }));
  }

  removeOption(sectionId: string, questionIndex: number, optionIndex: number): void {
    this.updateSection(sectionId, (draft) => ({
      ...draft,
      questions: draft.questions.map((question, index) =>
        index === questionIndex
          ? { ...question, options: question.options.filter((_, oIndex) => oIndex !== optionIndex) }
          : question
      )
    }));
  }

  saveSection(draft: SectionDraft): void {
    const module = this.editingModule();
    if (!module) return;

    const validationError = this.validateDraft(draft);
    if (validationError) {
      this.editorMessage.set(null);
      this.editorError.set(validationError);
      return;
    }

    const request = {
      title: draft.title.trim(),
      content: draft.content.trim(),
      imageUrl1: draft.imageUrl1.trim() || null,
      imageUrl2: draft.imageUrl2.trim() || null,
      videoUrl: draft.videoUrl.trim() || null,
      questions: draft.questions.map((question) => ({
        prompt: question.prompt.trim(),
        explanation: question.explanation.trim() || null,
        options: question.options.map((option) => ({
          text: option.text.trim(),
          correct: option.correct,
          feedback: option.feedback.trim() || null
        }))
      }))
    };

    this.savingSectionId.set(draft.sectionId);
    this.editorMessage.set(null);
    this.editorError.set(null);

    this.modulesService.saveSectionContent(module.id, draft.sectionId, request).subscribe({
      next: (res) => {
        this.savingSectionId.set(null);
        const updated = res.data;
        if (!updated) {
          this.editorError.set('No se recibió la respuesta del servidor.');
          return;
        }
        this.editorSections.update((sections) =>
          sections.map((section) =>
            section.sectionId === updated.sectionId ? this.toDraft(updated) : section
          )
        );
        this.editorMessage.set(`Sesión “${updated.title}” guardada correctamente.`);
        this.loadModules();
      },
      error: (err) => {
        this.savingSectionId.set(null);
        this.editorError.set(this.readError(err, 'No se pudo guardar la sesión.'));
      }
    });
  }

  // =========================================================================
  // Exportación y sesión
  // =========================================================================

  exportResults(): void {
    const header = [
      'Nombre',
      'Correo',
      'Estado',
      'Modulos completados',
      'Total modulos',
      'Modulos calificados',
      'Nota total',
      'Total posible',
      'Nota media',
      'Avance',
      'Ultima actividad'
    ];
    const rows = this.students().map((student) => [
      `${student.firstName} ${student.lastName}`,
      student.email,
      this.userStatusLabel(student.status),
      String(student.modulesCompleted),
      String(student.modulesTotal),
      String(student.gradedModules),
      student.totalScore === null ? '' : String(student.totalScore),
      String(student.modulesTotal * 100),
      student.averageScore === null ? '' : String(student.averageScore),
      `${student.progressPercent}%`,
      this.formatDate(student.lastActivityAt)
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'resultados_estudiantes_cyberacademy.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    this.exportSuccess.set(true);
  }

  onEscape(): void {
    if (this.editingModule()) this.closeContentEditor();
    else if (this.selectedStudent()) this.closeStudentDetail();
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/auth/login']);
  }

  // =========================================================================
  // Utilidades de presentación
  // =========================================================================

  fullName(student: StudentOverview): string {
    return `${student.firstName} ${student.lastName}`.trim();
  }

  userStatusLabel(status: UserStatus): string {
    switch (status) {
      case 'ACTIVE':
        return 'Activo';
      case 'SUSPENDED':
        return 'Suspendido';
      default:
        return 'Pendiente';
    }
  }

  userStatusClass(status: UserStatus): string {
    switch (status) {
      case 'ACTIVE':
        return 'ca-badge ca-badge--secure';
      case 'SUSPENDED':
        return 'ca-badge ca-badge--threat';
      default:
        return 'ca-badge ca-badge--warn';
    }
  }

  moduleStatusLabel(status: ProgressStatus): string {
    switch (status) {
      case 'COMPLETED':
        return 'Completado';
      case 'IN_PROGRESS':
        return 'En curso';
      case 'FAILED':
        return 'No aprobado';
      default:
        return 'Sin empezar';
    }
  }

  moduleStatusClass(status: ProgressStatus): string {
    switch (status) {
      case 'COMPLETED':
        return 'ca-badge--secure';
      case 'IN_PROGRESS':
        return 'ca-badge--warn';
      case 'FAILED':
        return 'ca-badge--threat';
      default:
        return '';
    }
  }

  formatScore(value: number | null): string {
    return value === null || value === undefined ? '—' : String(value);
  }

  formatTotal(student: StudentOverview): string {
    if (student.totalScore === null) return '—';
    return `${student.totalScore} / ${student.modulesTotal * 100}`;
  }

  relativeTime(iso: string | null): string {
    if (!iso) return 'Sin actividad';

    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diffMs / 60000);

    if (minutes < 1) return 'Ahora mismo';
    if (minutes < 60) return `Hace ${minutes} min`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Hace ${hours} h`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `Hace ${days} día${days === 1 ? '' : 's'}`;

    return this.formatDate(iso);
  }

  formatDate(iso: string | null): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  // =========================================================================
  // Internos
  // =========================================================================

  private updateSection(sectionId: string, updater: (draft: SectionDraft) => SectionDraft): void {
    this.editorSections.update((sections) =>
      sections.map((section) => (section.sectionId === sectionId ? updater(section) : section))
    );
  }

  private toDraft(section: AdminSectionContent): SectionDraft {
    const questions: QuestionDraft[] = section.questions.length
      ? section.questions.map((question) => ({
          prompt: question.prompt,
          explanation: question.explanation ?? '',
          options: question.options.map((option) => ({
            text: option.text,
            correct: option.correct,
            feedback: option.feedback ?? ''
          }))
        }))
      : [this.emptyQuestion()];

    return {
      sectionId: section.sectionId,
      type: section.type,
      order: section.order,
      title: section.title,
      content: section.content ?? '',
      imageUrl1: section.imageUrl1 ?? '',
      imageUrl2: section.imageUrl2 ?? '',
      videoUrl: section.videoUrl ?? '',
      questions
    };
  }

  private emptyQuestion(): QuestionDraft {
    return {
      prompt: '',
      explanation: '',
      options: [
        { text: '', correct: false, feedback: '' },
        { text: '', correct: false, feedback: '' },
        { text: '', correct: false, feedback: '' },
        { text: '', correct: false, feedback: '' }
      ]
    };
  }

  private validateDraft(draft: SectionDraft): string | null {
    for (const value of [draft.imageUrl1, draft.imageUrl2, draft.videoUrl]) {
      if (!value.trim()) continue;
      try {
        const url = new URL(value.trim());
        if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || value.trim().length > 2048) throw new Error();
      } catch {
        return 'Los enlaces de imágenes y video deben ser URL HTTPS válidas de hasta 2048 caracteres.';
      }
    }
    if (!draft.title.trim()) {
      return 'El título de la sesión es obligatorio.';
    }
    if (!draft.content.trim()) {
      return 'El contenido o las instrucciones de la sesión son obligatorios.';
    }
    if (draft.type === 'THEORY' && draft.questions.length !== 1) {
      return 'Cada teoría debe tener exactamente una pregunta de comprensión.';
    }
    if (draft.type === 'PRACTICE' && draft.questions.length === 0) {
      return 'La práctica debe tener al menos una pregunta.';
    }

    for (let index = 0; index < draft.questions.length; index++) {
      const question = draft.questions[index];
      if (!question.prompt.trim()) {
        return `La pregunta ${index + 1} necesita un enunciado.`;
      }
      if (question.options.length < 2) {
        return `La pregunta ${index + 1} debe tener al menos dos opciones.`;
      }
      if (question.options.some((option) => !option.text.trim())) {
        return `Completa el texto de todas las opciones de la pregunta ${index + 1}.`;
      }
      const correct = question.options.filter((option) => option.correct).length;
      if (correct !== 1) {
        return `Marca exactamente una opción correcta en la pregunta ${index + 1}.`;
      }
    }

    return null;
  }

  private readError(err: unknown, fallback: string): string {
    const error = err as { status?: number; error?: { message?: string } };
    if (error?.status === 0) {
      return 'No se pudo conectar con el servidor. Verifica que el backend esté en ejecución.';
    }
    if (error?.status === 403) {
      return 'Tu usuario no tiene permisos de administrador.';
    }
    return error?.error?.message || fallback;
  }
}
