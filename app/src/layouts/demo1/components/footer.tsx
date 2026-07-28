import { Container } from '@/components/common/container';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer">
      <Container>
        <div className="flex items-center justify-center gap-1.5 py-5 text-sm font-normal">
          <span className="text-muted-foreground">
            ©{currentYear} Made With
          </span>
          <span aria-label="love" role="img">
            ❤️
          </span>
          <span className="text-muted-foreground">By</span>
          <a
            href="https://kdmworks.id/"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-secondary-foreground hover:text-primary"
          >
            kdmworks
          </a>
        </div>
      </Container>
    </footer>
  );
}
