import importlib.machinery
import importlib.util
from pathlib import Path
import unittest

loader = importlib.machinery.SourceFileLoader('site_release', str(Path(__file__).with_name('avgst-site-release')))
spec = importlib.util.spec_from_loader(loader.name, loader)
release = importlib.util.module_from_spec(spec)
loader.exec_module(release)


class ReadinessPolicy(unittest.TestCase):
    def response(self, **changes):
        result = {'health': {'status': 'ok'}, 'ready': {'status': 'ready'}}
        for endpoint, values in changes.items():
            result[endpoint].update(values)
        return result

    def test_healthy_statuses_pass(self):
        self.assertTrue(release.matches_readiness(self.response()))

    def test_failed_dependency_or_liveness_cannot_pass(self):
        self.assertFalse(release.matches_readiness(self.response(ready={'status': 'not-ready'})))
        self.assertFalse(release.matches_readiness(self.response(health={'status': 'not-ok'})))


if __name__ == '__main__':
    unittest.main()
